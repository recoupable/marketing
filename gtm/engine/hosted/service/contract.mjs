import { createHash } from "node:crypto";
import assert from "node:assert/strict";
export const hash = (value) => createHash("sha256").update(value).digest("hex");
export const json = (value) => Buffer.from(JSON.stringify(value));
// Input compatibility with the operator's reviewed engine snapshot. Release hashes cover the deployed software.
export const revision = "82418e0723ed2ab5f1ee19f24b46aadaead02eaa";
export const manual = [
  "input.json",
  "agreements.json",
  "focus.json",
  "charges.json",
  "evidence.json",
  "reviews.json",
  "portfolio.csv",
  "relationships.csv",
  "exclusions.json",
  "watchlist.json",
  "press-config.json",
];
export const optional = [
  "decisions.json",
  "journeys.json",
  "enriched.json",
  "insights.json",
  "posts.json",
];
export const saved = [
  "team.json",
  "sales.json",
  "web.json",
  "responses.json",
  "hiring.json",
  "press.json",
  "payments.json",
];
export const other = ["media.json", "analysis/src/data.json", "frame.html"];
export const reportFile =
  /^(?:(?:workbench|graphed-map|dashboard|example-[a-z-]+)\.html|(?:attention|campaign-results|campaigns|revenue|accounts|unresolved)\.csv)$/;
export const assetFile =
  /^(?:[a-z-]{2,24}\.(?:mp4|png)|social\/(?:index\.html|[a-z0-9-]+\.(?:pdf|png))|Music rights examples\.pdf)$/;
export const digest = /^[a-f0-9]{64}$/;
export function verifySeed(seed, offline = false) {
  assert(
    seed?.format === 1 && seed.engine === revision && digest.test(seed.source),
  );
  // No extra metadata may cross the boundary from the operator computer.
  assert.deepEqual(Object.keys(seed).sort(), [
    "assets",
    "campaigns",
    "checked",
    "engine",
    "files",
    "format",
    "ids",
    "scope",
    "source",
    "workspaces",
  ]);
  for (const k of ["ids", "workspaces"])
    assert.deepEqual(Object.keys(seed[k]).sort(), ["sales", "team"]);
  assert.deepEqual(Object.keys(seed.scope).sort(), ["project", "team"]);
  assert(
    Array.isArray(seed.campaigns) &&
      seed.campaigns.every((v) => typeof v === "string" && v.length <= 128),
  );
  assert(new Date(seed.checked).toISOString() === seed.checked);
  assert(
    /^team_[0-9a-zA-Z]+$/.test(seed.scope.team) &&
      /^prj_[0-9a-zA-Z]+$/.test(seed.scope.project),
  );
  assert(
    seed.workspaces.team !== seed.workspaces.sales &&
      [seed.workspaces.team, seed.workspaces.sales].every((v) =>
        /^[a-z0-9-]+$/.test(v),
      ),
  );
  assert(
    seed.ids.team !== seed.ids.sales &&
      [seed.ids.team, seed.ids.sales].every((v) =>
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v),
      ),
  );
  const allowed = new Set([
    ...manual,
    ...optional,
    ...other,
    ...(offline ? saved : ["hiring.json"]),
  ]);
  for (const k of [...manual, ...other, ...(offline ? saved : [])])
    assert(Object.hasOwn(seed.files, k), "Required source missing");
  for (const [k, v] of Object.entries(seed.files))
    assert(
      allowed.has(k) &&
        typeof v === "string" &&
        v.length > 0 &&
        v.length < 12e6,
    );
  for (const [path, id] of Object.entries(seed.assets))
    assert(assetFile.test(path) && digest.test(id));
  const inputs = JSON.parse(seed.files["input.json"]);
  assert(
    inputs.priority === "music" && inputs.goal == null,
    "Check audience or target",
  );
  const agreements = JSON.parse(seed.files["agreements.json"]);
  // The operator-approved scorecard uses USD. Never treat another currency as USD.
  assert(
    agreements.some((a) => a.currency === "USD"),
    "Review the scorecard currency",
  );
  const reviews = JSON.parse(seed.files["focus.json"]);
  const checks = agreements.map(
    (a) => reviews.find((x) => x.deal === a.deal)?.checked,
  );
  assert(
    checks.length > 0 &&
      checks.every(
        (day) =>
          /^\d{4}-\d{2}-\d{2}$/.test(day) &&
          new Date(day).toISOString().slice(0, 10) === day &&
          day <= seed.checked.slice(0, 10),
      ),
  );
  return new Date(Math.min(...checks.map(Date.parse)) + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function verifyReport(report) {
  const { status, files, assets } = report;
  assert(
    status.format === 1 &&
      status.engine === revision &&
      digest.test(status.version),
  );
  assert(["snapshot", "live", "rehearsal"].includes(status.mode));
  assert(status.asOf === new Date(status.asOf).toISOString().slice(0, 10));
  assert(
    new Date(status.generated).toISOString() === status.generated &&
      status.generated.slice(0, 10) === status.asOf,
  );
  assert(
    new Date(status.reviewBy).toISOString().slice(0, 10) === status.reviewBy &&
      status.asOf <= status.reviewBy,
  );
  assert(Number.isSafeInteger(status.accounts) && status.accounts > 0);
  assert(
    status.mrr >= 0 &&
      Number.isSafeInteger(status.mrr) &&
      status.arr === status.mrr * 12,
  );
  assert(status.target === null && Array.isArray(status.warnings));
  assert(status.externalActions === 0 && status.scheduled === false);
  assert(
    Array.isArray(status.crm) &&
      status.crm.length === 2 &&
      new Set(status.crm.map((r) => r.kind)).size === 2,
  );
  for (const r of status.crm)
    assert(
      ["team", "sales"].includes(r.kind) && Number.isFinite(Date.parse(r.at)),
    );
  assert(
    typeof status.social === "boolean" && typeof status.http === "boolean",
  );
  assert(!status.social || Object.hasOwn(assets, "social/index.html"));
  for (const n of [status.deals, status.triage, status.signals, status.media])
    assert(Number.isSafeInteger(n) && n >= 0);
  assert(Object.keys(files).length === Object.keys(status.digests).length);
  for (const k of [
    "workbench.html",
    "dashboard.html",
    "graphed-map.html",
    "attention.csv",
    "campaign-results.csv",
  ])
    assert(Object.hasOwn(files, k));
  for (const [k, body] of Object.entries(files)) {
    assert(
      reportFile.test(k) &&
        typeof body === "string" &&
        hash(body) === status.digests[k],
    );
  }
  for (const [k, id] of Object.entries(assets))
    assert(assetFile.test(k) && digest.test(id));
  return report;
}
