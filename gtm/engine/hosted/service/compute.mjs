import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { storage } from "#gtm/storage.ts";
import { sources } from "#gtm/sources.ts";
import { brief } from "#gtm/brief.ts";
import { publishLocal } from "#gtm/publishLocal.ts";
import { rank } from "./rank.mjs";
import { restrictedFetch, inspectCrm } from "./sources.mjs";
import { marketing } from "./website.mjs";
import { statuses, noteCounts } from "./intake-evidence.mjs";
import {
  hash,
  revision,
  verifyReport,
  verifySeed,
  reportFile,
} from "./contract.mjs";

const raw = (path) => readFileSync(path, "utf8");
const get = (path) => JSON.parse(raw(path));
function status(stage) {
  process.send?.({ stage });
}
function scorecard(b, frame) {
  const data = get("analysis/src/data.json"),
    q = data.queries,
    web = get("web.json");
  const row = b.signed.totals.find((x) => x.currency === "USD");
  assert.equal(data.status, "complete");
  assert.equal(data.id, get("reviewed.json").id);
  assert.equal(q.rate.rows.at(-1).mrr, row.mrr / 100);
  assert.equal(q.rate.rows.at(-1).arr, row.arr / 100);
  const counts = statuses(get("responses.json"), web.query);
  assert.deepEqual(
    q.responses.rows,
    counts ?? [{ response: "Coverage unavailable", count: null }],
  );
  assert.deepEqual(
    q.receiptCoverage.rows,
    noteCounts(get("team.json").snapshot, b, web),
  );
  assert.equal(Object.keys(q).length, 18);
  assert(
    frame.split("__DESK_SNAPSHOT__").length === 2 &&
      frame.split("__DESK_DIGEST__").length === 2,
  );
  const safe = JSON.stringify(data)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
  const html = frame
    .replace("__DESK_DIGEST__", hash(safe))
    .replace("__DESK_SNAPSHOT__", () => safe);
  assert(!html.includes("/Users/") && !html.includes("@recoupable."));
  return { html, counts };
}
function verifySources(b, at, seed) {
  const { scope, workspaces } = seed;
  const h = b.health,
    web = get("web.json").query;
  assert(!h.demo && h.registry && h.crmCurrent && h.exclusions > 0);
  assert(
    h.attio.length === 2 &&
      h.attio.every((r) => Date.parse(r.at) <= at.getTime()),
  );
  assert(
    h.attio.some((r) => r.workspace === workspaces.team && r.kind === "team"),
  );
  assert(
    h.attio.some((r) => r.workspace === workspaces.sales && r.kind === "sales"),
  );
  assert(!b.signed.goal && b.priority === "music");
  assert.equal(h.jobs.asOf, b.asOf);
  assert.equal(b.news.asOf, b.asOf);
  assert.equal(web.team, scope.team);
  assert.equal(web.project, scope.project);
  assert.equal(web.until, new Date(b.asOf).toISOString());
  assert.equal(Date.parse(web.until) - Date.parse(web.since), 30 * 86400000);
  for (const row of b.signed.totals) {
    const active = b.signed.ledger.filter(
      (x) =>
        x.currency === row.currency &&
        x.kind === "retainer" &&
        x.signed <= b.asOf &&
        x.starts <= b.asOf &&
        (!x.ends || x.ends >= b.asOf),
    );
    assert.equal(
      row.mrr,
      active.reduce((n, x) => n + x.amount, 0),
    );
    assert.equal(row.arr, row.mrr * 12);
  }
}
async function build() {
  process.umask(0o077);
  status("inputs");
  const mode = process.argv[2],
    offline = mode === "rehearsal";
  assert(offline || mode === "live");
  const seed = get("seed.json"),
    due = verifySeed(seed, offline);
  const now = offline ? new Date(seed.checked) : new Date(),
    day = now.toISOString().slice(0, 10);
  status("agreements");
  assert(day <= due);
  globalThis.fetch = offline
    ? async () => {
        throw Error("Network disabled");
      }
    : restrictedFetch(seed, process.env);
  const dir = storage(process.cwd());
  mkdirSync("analysis/src", { recursive: true, mode: 0o700 });
  for (const [p, body] of Object.entries(seed.files)) {
    if (p !== "frame.html") writeFileSync(p, body, { flag: "wx", mode: 0o600 });
  }
  const env = {
    GTM_TEAM_WORKSPACE: seed.workspaces.team,
    GTM_SALES_WORKSPACE: seed.workspaces.sales,
    GTM_TEAM_TOKEN: process.env.GTM_TEAM_TOKEN,
    GTM_SALES_TOKEN: process.env.GTM_SALES_TOKEN,
    GTM_STRIPE_READ_TOKEN: process.env.GTM_STRIPE_READ_TOKEN,
  };
  const flags = offline
    ? {}
    : { attio: true, jobs: true, press: true, payments: true };
  if (!offline) {
    status("access");
    assert(
      env.GTM_TEAM_TOKEN &&
        env.GTM_SALES_TOKEN &&
        env.GTM_TEAM_TOKEN !== env.GTM_SALES_TOKEN,
    );
    assert(/^rk_live_[A-Za-z0-9]{12,}$/.test(env.GTM_STRIPE_READ_TOKEN ?? ""));
    assert(process.env.GTM_VERCEL_READ_TOKEN);
    await inspectCrm(seed, env);
    status("website");
    const { web, responses } = await marketing(
      day,
      process.env.GTM_VERCEL_READ_TOKEN,
      seed.scope,
    );
    dir.save("web.json", web);
    dir.save("responses.json", responses);
  }
  status("sources");
  const src = await sources(dir, day, flags, env, now);
  if (!offline) {
    for (const key of ["team", "sales", "payments", "press", "hiring"])
      assert(src.staged.has(key + ".json"));
    assert(src.health.attio.every((row) => row.at === now.toISOString()));
  }
  // The optional scoring and presentation adapters have no reason to see live credentials.
  for (const key of [
    "GTM_TEAM_TOKEN",
    "GTM_SALES_TOKEN",
    "GTM_VERCEL_READ_TOKEN",
    "GTM_STRIPE_READ_TOKEN",
  ]) {
    delete process.env[key];
    delete env[key];
  }
  globalThis.fetch = async () => {
    throw Error("Report rendering is offline");
  };
  status("analysis");
  assert(src.snapshots.every((c) => seed.ids[c.kind] === c.workspaceId));
  const b = await brief(dir, src);
  verifySources(b, now, seed);
  if (offline) assert(b.version === seed.source, "Snapshot drift");
  publishLocal(dir, src, b);
  const stamp = get("status.json"),
    files = {};
  assert(stamp.complete && stamp.version === b.version);
  for (const [name, expected] of Object.entries(stamp.files)) {
    assert(hash(readFileSync(dir.file(name))) === expected);
    if (reportFile.test(name)) files[name] = raw(name);
  }
  status("map");
  const map = rank(b, await import("../map/lib/score.mjs"));
  assert(map.accounts > 0 && map.sha256 === hash(map.html));
  files["graphed-map.html"] = map.html;
  status("scorecard");
  await import("../report/measures.mjs");
  const { html, counts } = scorecard(b, seed.files["frame.html"]);
  files["dashboard.html"] = html;
  const warnings = [];
  if (!counts)
    warnings.push(
      "HTTP totals unavailable. Web Analytics and CRM receipts remain separate.",
    );
  if (Date.parse(due) - Date.parse(day) <= 7 * 86400000)
    warnings.push("Review signed deal stages by " + due + " UTC.");
  if (b.outside.stale)
    warnings.push("Review changed or expired opportunity records.");
  const current = Object.fromEntries(
    b.media.flatMap((x) => [
      [x.id + ".mp4", x.sha256],
      [x.id + ".png", x.poster],
    ]),
  );
  if (b.media.length !== b.assets.length)
    warnings.push(
      "Creative changed. Review this month’s scripts before rendering new media.",
    );
  const campaigns = new Set(b.assets.map((c) => c.campaign));
  const social =
    seed.campaigns.length > 0 && seed.campaigns.every((c) => campaigns.has(c));
  if (!social)
    warnings.push("The saved carousel library is for a different campaign.");
  const assets = Object.fromEntries(
    Object.entries(seed.assets).filter(
      ([name, id]) =>
        name === "Music rights examples.pdf" ||
        (name.startsWith("social/") ? social : current[name] === id),
    ),
  );
  for (const [name, id] of Object.entries(current)) assert(assets[name] === id);
  const usd = b.signed.totals.find((x) => x.currency === "USD");
  const statusInfo = {
    format: 1,
    engine: revision,
    mode,
    asOf: b.asOf,
    version: b.version,
    generated: now.toISOString(),
    checked: seed.checked,
    reviewBy: due,
    accounts: map.accounts,
    signals: map.signals,
    deals: b.counts.sales,
    triage: b.counts.triage,
    mrr: usd.mrr,
    arr: usd.arr,
    target: null,
    warnings,
    crm: hardenCrm(b.health.attio),
    web: get("web.json").query.since.slice(0, 10),
    http: !!counts,
    signed: usd.clients,
    scheduled: false,
    externalActions: 0,
    media: b.media.length,
    social,
    digests: Object.fromEntries(
      Object.entries(files).map(([k, v]) => [k, hash(v)]),
    ),
  };
  status("verification");
  if (!offline) assert.equal(day, new Date().toISOString().slice(0, 10));
  const verified = verifyReport({ status: statusInfo, files, assets });
  writeFileSync(
    "result.json",
    JSON.stringify({ report: verified, hiring: raw("hiring.json") }),
    { flag: "wx", mode: 0o600 },
  );
}
function hardenCrm(rows) {
  return rows.map(({ kind, at }) => ({ kind, at }));
}
build().catch((err) => {
  if (
    process.argv[2] === "rehearsal" &&
    process.env.LOCAL_DIAGNOSTICS === "1"
  ) {
    const location = String(err.stack)
      .split("\n")
      .filter((l) => /^\s+at.*:(\d+):(\d+)\)?$/.test(l))
      .slice(0, 4)
      .map((l) => l.replace(/^.*\//, "").replace(/[^a-zA-Z0-9.:-]/g, ""));
    process.send?.({ trace: location });
  }
  process.exitCode = 1;
});
