import { hash, revision } from "../service/contract.mjs";
import { scratch } from "./store.mjs";
import { install } from "../service/desk.mjs";
export const env = {
  GTM_TEAM_TOKEN: "testOnlyTeam",
  GTM_SALES_TOKEN: "testOnlySales",
  GTM_STRIPE_READ_TOKEN: ["rk", "live", "syntheticTestOnly"].join("_"),
  GTM_VERCEL_READ_TOKEN: "unit_test",
};
export const start = Date.parse("2027-01-02T03:00Z");
export const image = Buffer.from("Sample media for range tests");
const verdict = hash("synthetic verdict");
const today = new Date(start).toISOString();
const content = Object.fromEntries(
  [
    "dashboard.html",
    "workbench.html",
    "graphed-map.html",
    "attention.csv",
    "campaign-results.csv",
  ].map((k) => [k, "Private synthetic sample for " + k]),
);
const report = {
  files: content,
  assets: { "demo.mp4": hash(image) },
  status: {
    engine: revision,
    format: 1,
    asOf: "2027-01-02",
    generated: today,
    mode: "snapshot",
    version: verdict,
    accounts: 8,
    mrr: 50000,
    arr: 600000,
    deals: 1,
    triage: 2,
    target: null,
    externalActions: 0,
    scheduled: false,
    checked: today,
    reviewBy: "2027-02-01",
    warnings: [],
    crm: [
      { kind: "team", at: today },
      { kind: "sales", at: today },
    ],
    signals: 5,
    media: 0,
    social: false,
    http: false,
    web: "2026-12-03",
    digests: Object.fromEntries(
      Object.entries(content).map(([k, v]) => [k, hash(v)]),
    ),
  },
};
export const sample = () => {
  const files = {
    "input.json": '{"priority":"music"}',
    "agreements.json": '[{"deal":"s1","currency":"USD"}]',
    "focus.json": '[{"deal":"s1","checked":"2027-01-02"}]',
    "reviews.json": "[]",
    "charges.json": "[]",
    "portfolio.csv": "test",
    "relationships.csv": "test",
    "media.json": "[]",
    "evidence.json": "[]",
    "watchlist.json": "[]",
    "press-config.json": "{}",
    "analysis/src/data.json": "{}",
    "frame.html": "shell",
    "exclusions.json": '{"exclusions":[]}',
  };
  const seed = {
    scope: { team: "team_ExampleTeam", project: "prj_ExampleProject" },
    workspaces: { team: "demo-team", sales: "demo-sales" },
    engine: revision,
    format: 1,
    checked: today,
    source: verdict,
    ids: {
      team: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      sales: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
    },
    files,
    assets: report.assets,
    campaigns: [],
  };
  return {
    seed,
    assets: new Map([["demo.mp4", image]]),
    report: structuredClone(report),
  };
};
export async function init() {
  const local = scratch();
  const id = await install(local.store, sample());
  return { ...local, id };
}
export const compute =
  (when = start, extra = {}) =>
  async () => {
    const r = structuredClone(report);
    const generated = new Date(when).toISOString(),
      asOf = generated.slice(0, 10);
    r.status = {
      ...r.status,
      mode: "live",
      asOf,
      generated,
      version: hash(generated),
      ...extra,
    };
    return { report: r, hiring: JSON.stringify({ asOf }) };
  };
