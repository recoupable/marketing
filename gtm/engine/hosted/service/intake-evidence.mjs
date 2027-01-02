// Only aggregate, completed UTC days are exported. Request bodies and visitor IDs are never requested.
import assert from "node:assert/strict";
const total = (rows, field) => rows.reduce((sum, row) => sum + row[field], 0);
const value = "vercel_request_count_sum";
export const pathFilter =
  "request_path eq '/api/inquiries' and request_method eq 'POST'";
const complete = (window) => {
  const a = Date.parse(window.since),
    z = Date.parse(window.until);
  assert(
    a % 86400000 === 0 && z % 86400000 === 0 && z > a && z - a <= 31 * 86400000,
  );
  return Array.from({ length: (z - a) / 86400000 }, (_, i) =>
    new Date(a + i * 86400000).toISOString(),
  );
};
export function responseCounts(report, window) {
  const { query: q, data, summary } = report;
  const days = complete(window);
  assert(q.metric === "vercel.request.count" && q.aggregation === "sum");
  assert.deepEqual(q.groupBy, ["http_status"]);
  assert.deepEqual(q.granularity, { days: 1 });
  assert.equal(
    q.filter,
    "(" + pathFilter + ") and (environment eq 'production')",
  );
  assert(q.startTime === window.since && q.endTime === window.until);
  assert(Array.isArray(summary) && summary.length > 0 && summary.length < 50);
  const codes = new Set();
  const acceptable = (r) =>
    (typeof r.http_status === "string" || Number.isInteger(r.http_status)) &&
    /^[1-5]\d\d$/.test(String(r.http_status)) &&
    Number.isSafeInteger(r[value]) &&
    r[value] >= 0;
  for (const row of summary) {
    const code = String(row.http_status);
    assert(acceptable(row) && !codes.has(code));
    codes.add(code);
    const subset = data.filter((x) => String(x.http_status) === code);
    assert(subset.every(acceptable));
    assert.deepEqual(subset.map((r) => r.timestamp).sort(), days);
    assert.equal(total(subset, value), row[value]);
  }
  assert.equal(data.length, days.length * codes.size);
  return summary.map((row) => ({
    status: String(row.http_status),
    count: row[value],
  }));
}
const description = {
  200: "Successful request",
  400: "Bad request",
  401: "Authentication required",
  403: "Access denied",
  405: "Method rejected",
  413: "Body too large",
  415: "Unsupported type",
  422: "Invalid data",
  429: "Rate limited",
  500: "Internal error",
  502: "Gateway error",
  503: "Unavailable",
  504: "Gateway timeout",
};
export function statuses(snapshot, window) {
  if (
    !snapshot?.available ||
    !["project", "team", "since", "until"].every(
      (k) => window[k] && snapshot[k] === window[k],
    )
  )
    return;
  let items;
  try {
    items = responseCounts(snapshot.report, window);
  } catch {
    return;
  }
  const rows = items
    .filter((x) => !x.status.startsWith("5"))
    .sort((a, b) => a.status.localeCompare(b.status))
    .map((x) => ({
      response: x.status + " · " + (description[x.status] || "Other response"),
      count: x.count,
    }));
  rows.push({
    response: "5xx · Server errors",
    count: total(
      items.filter((x) => x.status.startsWith("5")),
      "count",
    ),
  });
  return rows;
}
export function noteCounts(team, agenda, web) {
  const { since, until } = web.query;
  const from = Date.parse(since),
    to = Date.parse(until);
  const typed = team.website.filter(
    (n) => n.type === "inquiry" && /^[a-f0-9]{64}$/.test(n.submission ?? ""),
  );
  const repeated = new Set(
    Object.entries(Object.groupBy(typed, (n) => n.submission))
      .filter(([, v]) => v.length !== 1)
      .map(([k]) => k),
  );
  const inside = typed.filter(
    (n) => Date.parse(n.at) >= from && Date.parse(n.at) < to,
  );
  const inbox = new Map(agenda.inbox.queue.map((n) => [n.id, n]));
  const events = new Set(web.receipts.map((r) => r.id));
  const unique = new Set(inside.map((n) => n.submission));
  const exact = [],
    missing = [],
    check = new Set();
  for (const note of inside) {
    const r = inbox.get(note.id);
    assert(r);
    if (
      repeated.has(note.submission) ||
      r.conflict ||
      (!r.seen && events.has(note.submission))
    )
      check.add(note.submission);
    else if (r.seen && events.has(note.submission)) exact.push(r);
    else missing.push(r);
  }
  assert.equal(unique.size, exact.length + missing.length + check.size);
  return [
    { stage: "Distinct CRM receipts", count: unique.size },
    { stage: "Matched in analytics", count: exact.length },
    { stage: "Absent from analytics", count: missing.length },
    { stage: "Duplicate or conflict", count: check.size },
    {
      stage: "Vendors among absent",
      count: missing.filter((r) => r.disposition === "vendor").length,
    },
  ];
}
