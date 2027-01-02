import test from "node:test";
import assert from "node:assert/strict";
import { fixture, today, uuid } from "./gtmFixture.ts";
import { rows, csv } from "../lib/gtm/normalize.ts";
import { serviceResults } from "../lib/gtm/serviceResults.ts";
import { campaignDetails } from "../lib/gtm/campaignDetails.ts";
import { followUpQueue } from "../lib/gtm/followUpQueue.ts";
import { activeMembers } from "../lib/gtm/crm/members.ts";
import { analyticsDimensions } from "../lib/gtm/analyticsDimensions.ts";
import { inquiries } from "../lib/gtm/inquiries.ts";
import { creativeWindows } from "../lib/gtm/creativeWindows.ts";
import { signedCampaigns } from "../lib/gtm/signedCampaigns.ts";
import { attribution } from "../lib/gtm/attribution.ts";
import { brief } from "../lib/gtm/brief.ts";

test("CRM owners are active, unique members of the selected workspace", () => {
  const member = {
    id: { workspace_member_id: uuid, workspace_id: "team" },
    access_level: "admin",
  };
  assert.deepEqual(activeMembers({ data: [member] }, "team"), [uuid]);
  for (const role of ["suspended", "unknown"])
    assert.deepEqual(
      activeMembers({ data: [{ ...member, access_level: role }] }, "team"),
      [],
    );
  assert.throws(
    () => activeMembers({ data: [member] }, "sales"),
    /workspace membership/,
  );
  assert.throws(
    () => activeMembers({ data: [member, member] }, "team"),
    /workspace membership/,
  );
});

test("only allowlisted form routes and coarse failure details enter a saved report", () => {
  const id = "a".repeat(64);
  const { receipts, failures } = analyticsDimensions(
    [{ requestPath: "/unrecognized", count: 1, "eventData/submission_id": id }],
    [
      {
        "eventData/reason": "rejected",
        "eventData/failure_kind": "untrusted text",
        count: 1,
        visitors: 1,
      },
    ],
    [],
  );
  assert.equal(receipts.length, 0);
  assert.equal(failures[0].detail, undefined);
  const query = { since: "2026-10-21T00:00:00Z", until: today + "T00:00:00Z" };
  const data = [
    { eventName: "inquiry_failed", count: 1, visitors: 1 },
    { eventName: "cta_click", count: 42, visitors: 10 },
  ];
  const daily = {
    timestamp: "2026-11-14T00:00:00Z",
    eventName: "inquiry_failed",
    count: 1,
  };
  const metrics = { query, receipts, failures, data, byDay: [daily] };
  assert.ok(inquiries(undefined, [], metrics).web);
  assert.throws(
    () => inquiries(undefined, [], { ...metrics, byDay: [] }),
    /reconcile/,
  );
  assert.throws(
    () =>
      inquiries(undefined, [], {
        ...metrics,
        failures: [{ ...failures[0], detail: "untrusted text" }],
      }),
    /validation/,
  );
  assert.throws(
    () =>
      inquiries(undefined, [], {
        ...metrics,
        receipts: [{ id, count: 1, path: "/private" }],
      }),
    /validation/,
  );
});

test("an actionable receipt precedes a newer unmatched note and only a real deadline enters the task column", async (t) => {
  const { dir, src } = await fixture(t);
  const team = src.snapshots[0];
  const note = team.website[0];
  note.submission = "a".repeat(64);
  note.at = "2026-11-07";
  team.website.push({
    ...note,
    id: "late",
    submission: "b".repeat(64),
    at: "2026-11-17",
  });
  src.web = {
    query: { since: "2026-11-01T00:00:00Z", until: today + "T00:00:00Z" },
    data: [{ eventName: "inquiry_submitted", count: 1, visitors: 1 }],
    receipts: [{ id: note.submission, count: 1, path: "/contact" }],
  };
  const b = await brief(dir, src);
  assert.deepEqual(
    b.inbox.queue.map((r) => [r.id, r.needsReview, r.actionable]),
    [
      [note.id, true, true],
      ["late", true, false],
    ],
  );
  const inbox = rows(followUpQueue(b), ["system", "due"]).filter(
    (r) => r.system === "Inbox",
  );
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].due, "");
});

test("campaign export preserves the script, exact reviewed cut and numeric changes", async (t) => {
  const { b } = await fixture(t);
  const record = rows(campaignDetails(b), [
    "script_json",
    "creative_version",
    "review_version",
  ])[0];
  assert.equal(record.creative_version, b.assets[0].version);
  assert.equal(record.review_version, b.assets[0].reviewVersion);
  assert.deepEqual(JSON.parse(record.script_json), b.assets[0].script);
  b.signed.totals.push({
    currency: "USD",
    mrr: 0,
    arr: 0,
    previous: today,
    last: 500,
    netChange: -500,
    activeProjects: 1200,
    changes: [],
    uncredited: 0,
    clients: 0,
    conditional: 0,
    projectFees: 0,
  });
  const service = rows(serviceResults(b), [
    "net_change_minor",
    "active_fixed_scope_minor",
  ]).at(-1)!;
  assert.equal(service.net_change_minor, "-500");
  assert.equal(service.active_fixed_scope_minor, "1200");
  assert.ok(csv([["-500"]]).includes("'-500"));
});

test("a repeated creative cannot switch accounts or currency even across disjoint dates", async (t) => {
  const { src } = await fixture(t);
  const report = src.input.performance[0];
  const later = { ...report, from: today, to: today };
  const first = { account: "1", report };
  for (const second of [
    { account: "2", report: later },
    { account: "1", report: { ...later, currency: "EUR" } },
  ])
    assert.throws(
      () => creativeWindows([first, second]),
      /account or currency/,
    );
  assert.equal(
    creativeWindows([first, { account: "1", report: later }]).length,
    2,
  );
});

test("signed terms do not replace a missing receipt when assessing campaign cash", async (t) => {
  const { src, dir } = await fixture(t);
  const report = await brief(dir, src);
  const f = attribution(
    src.input.events.filter((e) => e.kind !== "payment" && e.kind !== "refund"),
    src.input.performance,
    today,
  );
  const ad = f.campaigns[0];
  assert.equal(ad.net, null);
  const row = {
    id: "r",
    company: "Example",
    link: "https://example.org/",
    deal: "deal",
    line: "Recurring",
    kind: "retainer" as const,
    active: true,
    signed: today,
    starts: today,
    checked: today,
    amount: 500,
    currency: ad.currency,
    conditional: 0,
    source: "Executed",
    terms: "Recurring fee",
    reviewDue: false,
    credit: {
      campaign: ad.campaign,
      creative: ad.creative,
      channel: ad.channel,
      at: ad.from + "T00:00:00Z",
    },
    journey: report.funnel.paths[0].id,
  };
  const measured = signedCampaigns([row], f)[0];
  assert.equal(measured.mrr, 500);
  assert.equal(measured.decision, "Reconcile receipts");
  const project = {
    ...row,
    id: "p",
    kind: "one-time" as const,
    line: "Review",
    amount: 900,
  };
  const credited = signedCampaigns([row, project], f)[0];
  assert.deepEqual(
    [credited.mrr, credited.arr, credited.projects],
    [500, 6000, 900],
  );
  const incomplete = {
    ...f,
    campaigns: [{ ...ad, tracked: false, complete: false, won: null }],
  };
  const held = signedCampaigns([row, project], incomplete)[0];
  assert.deepEqual([held.mrr, held.arr, held.projects], [null, null, null]);
  assert.equal(held.decision, "Check tracking");
});
