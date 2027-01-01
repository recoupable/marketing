import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { validate } from "./normalize.ts";
import { inquiries, websiteSchema } from "./inquiries.ts";

const count = z.number().int().nonnegative().safe();
const metric = z.object({
  eventName: z.string().min(1),
  visitors: count,
  count,
});
const daily = z.object({
  timestamp: z.iso.datetime(),
  eventName: z.string(),
  visitors: count,
  count,
});
const submission = z.object({
  "eventData/submission_id": z.string().nullish(),
  requestPath: z.string().nullish(),
  count,
});
const failure = z.object({
  "eventData/reason": z.string().nullish(),
  "eventData/failure_kind": z.string().nullish(),
  count,
  visitors: count,
});
const sourceRow = metric.extend({ "eventData/source": z.string().nullish() });
const knownSources = new Set([
  "/contact",
  "/start-project",
  "/acquisitions/contact",
  "/operations/contact",
  "/royalty-reporting",
]);
const reasons = new Set(["validation", "network", "rejected", "timeout"]);
const details = new Set([
  "rate_limited",
  "access_denied",
  "invalid_request",
  "service_unavailable",
  "unconfirmed_receipt",
  "unexpected_status",
]);
const campaign = metric.extend({ utmCampaign: z.string().nullish() });
const response = z.object({ data: z.array(z.unknown()).max(99) });
const names = ["inquiry_failed", "inquiry_started", "inquiry_submitted"];
const filter = (events: string[]) =>
  events.map((v) => "eventName eq '" + v + "'").join(" or ");
type Client = (query: string) => Promise<unknown>;

// Use the documented GET endpoint and the operator's existing Vercel CLI login. Do not pass
// database credentials, other provider tokens or session cookies to the subprocess.
const cli: Client = async (path) => {
  try {
    const { stdout } = await promisify(execFile)(
      "vercel",
      ["api", path, "--method", "GET"],
      {
        env: {
          HOME: process.env.HOME,
          PATH: process.env.PATH,
          TMPDIR: process.env.TMPDIR,
          VERCEL_TELEMETRY_DISABLED: "1",
        },
        timeout: 30000,
        maxBuffer: 1024 * 1024,
      },
    );
    return JSON.parse(stdout);
  } catch {
    throw Error(
      "Vercel Web Analytics read failed. Check CLI access to the selected project. Previous snapshot retained.",
    );
  }
};
export async function website(
  project: string,
  team: string,
  asOf: string,
  query: Client = cli,
) {
  if (!/^prj_[a-zA-Z0-9]+$/.test(project) || !/^team_[a-zA-Z0-9]+$/.test(team))
    throw Error("Expected Vercel project and team IDs");
  const last = Date.parse(asOf),
    since = new Date(last - 30 * 86400000).toISOString();
  const until = new Date(last).toISOString();
  const read = async (by: string[], condition?: string) => {
    const p = new URLSearchParams({
      projectId: project,
      teamId: team,
      since,
      until: new Date(last - 1).toISOString(),
      limit: "100",
    });
    for (const k of by) p.append("by", k);
    if (condition) p.set("filter", condition);
    const result = await query(
      "/v1/query/web-analytics/events/aggregate?" + p.toString(),
    );
    return validate(
      response,
      result,
      "Analytics response or possible 100-row truncation",
    ).data;
  };
  const data = validate(
    z.array(metric),
    await read(["eventName"]),
    "Analytics totals",
  );
  const byDay = validate(
    z.array(daily),
    await read(["day", "eventName"], filter(names)),
    "Daily analytics",
  );
  const totals = (event: string) =>
    data.find((x) => x.eventName === event)?.count ?? 0;
  if (
    byDay.some((row) => !names.includes(row.eventName)) ||
    names.some(
      (name) =>
        totals(name) !==
        byDay
          .filter((row) => row.eventName === name)
          .reduce((n, row) => n + row.count, 0),
    )
  )
    throw Error("Daily and total inquiry counts differ");
  const rows = validate(
    z.array(submission),
    await read(
      ["eventData/submission_id", "requestPath"],
      filter(["inquiry_submitted"]),
    ),
    "Submission receipts",
  );
  if (rows.reduce((n, row) => n + row.count, 0) !== totals("inquiry_submitted"))
    throw Error("Submission total changed during refresh");
  // Preserve the gap as unaccounted events. Never store a path, address or ID from an unexpected format.
  const receipts = rows.flatMap((r) => {
    const id = r["eventData/submission_id"],
      path = r.requestPath;
    return id &&
      /^[a-f0-9]{64}$/.test(id) &&
      path &&
      /^\/[a-z0-9/-]*$/i.test(path)
      ? [{ id, path, count: r.count }]
      : [];
  });
  // The API accepts two grouping keys. Keep origin and failure detail as separate breakdowns.
  const failures = validate(
    z.array(failure),
    await read(
      ["eventData/reason", "eventData/failure_kind"],
      filter(["inquiry_failed"]),
    ),
    "Failed submissions",
  ).map((row) => {
    const reason = row["eventData/reason"] || "",
      detail = row["eventData/failure_kind"] || "";
    return {
      "eventData/reason": reasons.has(reason) ? reason : "unknown",
      detail: reason === "rejected" && details.has(detail) ? detail : undefined,
      count: row.count,
      visitors: row.visitors,
    };
  });
  const forms = validate(
    z.array(sourceRow),
    await read(["eventData/source", "eventName"], filter(names)),
    "Submission sources",
  ).map((row) => ({
    path: knownSources.has(row["eventData/source"] || "")
      ? row["eventData/source"]!
      : "Unknown",
    eventName: row.eventName,
    count: row.count,
    visitors: row.visitors,
  }));
  if (
    forms.some((row) => !names.includes(row.eventName)) ||
    names.some(
      (name) =>
        totals(name) !==
        forms
          .filter((row) => row.eventName === name)
          .reduce((n, row) => n + row.count, 0),
    )
  )
    throw Error("Form sources do not reconcile");
  if (
    failures.reduce((n, row) => n + row.count, 0) !== totals("inquiry_failed")
  )
    throw Error("Failure reasons do not reconcile");
  const channel = validate(
    z.array(campaign),
    await read(
      ["utmCampaign", "eventName"],
      filter(["inquiry_submitted", "inquiry_started", "subscribe_submitted"]),
    ),
    "Campaign evidence",
  ).map((c) => ({
    ...c,
    utmCampaign:
      c.utmCampaign && /^[a-z0-9_.:-]{1,160}$/i.test(c.utmCampaign)
        ? c.utmCampaign
        : "",
  }));
  const result = {
    query: { project, team, since, until, groupBy: ["eventName"], limit: 100 },
    data,
    byDay,
    receipts,
    failures,
    forms,
    channel,
  };
  inquiries(
    undefined,
    [],
    validate(websiteSchema, result, "Website reconciliation"),
  );
  return result;
}
