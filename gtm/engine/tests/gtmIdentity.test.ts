import test from "node:test";
import assert from "node:assert/strict";
import { fixture, now, today, reason, uuid } from "./gtmFixture.ts";
import { waterfall } from "../lib/gtm/contacts.ts";
import { brief } from "../lib/gtm/brief.ts";
import { plan } from "../lib/gtm/plan.ts";

test("a name and title cannot carry a verified address to an unlinked buyer", async (t) => {
  const { src } = await fixture(t);
  const c = src.input.contacts[0];
  const publicRole = {
    ...c,
    email: undefined,
    verifiedOn: undefined,
    provider: "public" as const,
  };
  const candidate = { ...c, provider: "getleads" as const };
  for (const records of [
    [publicRole, candidate],
    [candidate, publicRole],
  ]) {
    const rows = waterfall(records, today, new Set());
    assert.equal(rows.length, 2);
    assert.ok(
      rows.every(
        (r) =>
          r.reason === "Conflicting identity" &&
          !r.workEmail &&
          r.role === "unknown",
      ),
    );
  }
  const shared = waterfall(
    [c, { ...candidate, name: "Another person" }],
    today,
    new Set(),
  );
  assert.ok(
    shared.every(
      (row) => !row.workEmail && row.reason === "Conflicting identity",
    ),
  );
  const profile = "https://www.linkedin.com/in/demo";
  const rows = waterfall(
    [
      { ...publicRole, profile },
      { ...candidate, roleVerified: false, profile: profile + "/" },
    ],
    today,
    new Set(),
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].workEmail, c.email);
  const exact = waterfall(
    [c, { ...candidate, roleVerified: false }],
    today,
    new Set([c.email!]),
  );
  assert.equal(exact.length, 1);
  assert.equal(exact[0].reason, "Suppressed");
});

test("exact CRM person links bind a work address and expose conflicting names", async (t) => {
  const { src } = await fixture(t);
  const row = {
    ...src.input.contacts[0],
    profile: undefined,
    provider: "crm" as const,
    source: "https://app.attio.com/team/person/p1/overview",
  };
  const role = { ...row, email: undefined, verifiedOn: undefined };
  const verified = { ...row, roleVerified: false };
  const unified = waterfall([role, verified], today, new Set());
  assert.equal(unified.length, 1);
  assert.equal(unified[0].workEmail, verified.email);
  const conflicting = waterfall(
    [role, { ...row, name: "Different Person" }],
    today,
    new Set(),
  );
  assert.equal(conflicting.length, 2);
  assert.ok(conflicting.every((r) => r.role === "unknown" && !r.workEmail));
  assert.equal(
    waterfall(
      [
        role,
        { ...verified, source: verified.source.replace("/team/", "/sales/") },
      ],
      today,
      new Set(),
    ).length,
    2,
  );
});

test("in-window inquiries need one exact receipt and one CRM note before task or admission", async (t) => {
  const { src, dir } = await fixture(t);
  const team = src.snapshots[0];
  const note = team.website[0];
  const id = "d".repeat(64);
  note.submission = id;
  src.reviews = [
    {
      note: note.id,
      checked: today,
      reason: "Scope and buyer confirmed",
      reply: "Draft awaiting review",
      disposition: "services",
      market: "funds",
    },
  ];
  const admit = { ...reason, action: "admit", note: note.id, owner: uuid };
  const task = {
    ...reason,
    action: "task",
    workspace: "team",
    object: "people",
    record: note.person,
    owner: uuid,
    content: "Confirm scope",
    deadline: "2026-11-22T16:00:00Z",
  };
  for (const [receipt, count, ok, saved] of [
    [id, 1, true, undefined],
    [id, 1, true, "/contact"],
    [id, 1, false, "/start-project"],
    [id, 2, false],
    ["b".repeat(64), 1, false],
    ["", 0, false],
  ] as const) {
    note.path = saved;
    src.web = {
      query: { since: "2026-11-01T00:00:00Z", until: "2026-11-20T00:00:00Z" },
      data: [{ eventName: "inquiry_submitted", count, visitors: 1 }],
      receipts: receipt ? [{ id: receipt, path: "/contact", count }] : [],
    };
    const b = await brief(dir, src);
    assert.equal(b.inbox.queue[0].conflict, saved === "/start-project");
    assert.equal(b.inbox.queue[0].path, saved);
    assert.equal(!!b.inbox.reconciliation?.[0]?.matched, ok);
    assert.equal(b.inbox.queue[0].actionable, ok);
    assert.equal(b.inbox.queue[0].needsReview, true);
    assert.equal(
      b.inbox.queue[0].reply,
      ok ? "Draft awaiting review" : undefined,
    );
    for (const req of [task, admit])
      assert.equal(plan(req, b, src, [], now).blockers.length === 0, ok);
  }
  team.people[0].company = team.companies[0].id;
  team.companies[0].fit = "Fund / music finance";
  team.lists.agency_leads.push({
    id: "existing",
    record: note.person,
    object: "people",
    assigned: true,
    stage: "Discovery",
    created: today,
  });
  const agency = await brief(dir, src);
  assert.equal(plan(task, agency, src, [], now).blockers.length, 0);
  assert.ok(plan(admit, agency, src, [], now).blockers.length);
  team.tasks.push({
    id: "pending",
    linked: [note.person],
    done: false,
    due: today,
  });
  assert.ok(plan(task, await brief(dir, src), src, [], now).blockers.length);
});
