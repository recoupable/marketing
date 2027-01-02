import assert from "node:assert/strict";
import test from "node:test";
import { fixture, today } from "./gtmFixture.ts";
import { score } from "../lib/gtm/score.ts";
import { mapAccounts } from "../lib/gtm/mapAccounts.ts";
import { waterfall, allowed } from "../lib/gtm/contacts.ts";
import { brief } from "../lib/gtm/brief.ts";
import { crosswalk } from "../lib/gtm/pipeline.ts";

test("signals decay once per type with expiry, duplicate and evidence checks", async (t) => {
  const { src } = await fixture(t);
  const { input } = src,
    s = input.signals[0];
  const result = score(
    input.accounts[0],
    [
      s,
      { ...s, kind: "news", source: s.source + "?from=rss" },
      { ...s, at: "2025-05-04" },
      { ...s, kind: "news", at: "2027-05-04" },
      { ...s, source: "https://other.example", verified: false },
      {
        ...s,
        fact: "Another event",
        source: "https://other.example",
        at: "2026-11-15",
      },
    ],
    today,
    input,
    true,
  );
  assert.equal(result.heat, 24);
  assert.deepEqual(
    new Set(result.evidence.map((e) => e.reason)),
    new Set([
      "Future",
      "Expired",
      "Unverified",
      "Counted",
      "Earlier evidence of same type",
      "Duplicate",
    ]),
  );
  assert.equal(
    score(input.accounts[0], [{ ...s, at: "2026-10-21" }], today, input, true)
      .heat,
    13,
  );
  assert.equal(
    score(
      input.accounts[0],
      [s],
      today,
      { ...input, weights: { acquisition: 0 } },
      true,
    ).heat,
    0,
  );
});
test("one blocked customer or active relationship in either CRM overrides fit and a new signal", async (t) => {
  const { b, src, dir } = await fixture(t);
  const domain = "orchard.example";
  assert.equal(b.map.accounts.find((a) => a.domain === domain)?.ready, true);
  for (const s of src.snapshots) {
    s.companies.push({
      id: "company",
      domains: [domain],
      name: "Orchard Rights",
      owner: true,
      last: today,
    });
    const held = await brief(dir, src);
    assert.equal(held.drafts.length, 0);
    assert.equal(held.lists.selected.length, 0);
    s.companies.pop();
    s.people.push({
      id: "fresh",
      emails: ["active@orchard.example"],
      last: today,
      unsubscribed: false,
    });
    assert.equal((await brief(dir, src)).drafts.length, 0);
    s.people.at(-1)!.last = "invalid-date";
    assert.equal((await brief(dir, src)).drafts.length, 0);
    s.people.pop();
  }
  src.input.blockedDomains.push(domain);
  assert.equal((await brief(dir, src)).drafts.length, 0);
});
test("shared brands, duplicate names, related companies and many-to-one aliases need review", async (t) => {
  const { src } = await fixture(t);
  const group = () =>
    mapAccounts(
      src.input,
      src.data,
      src.snapshots,
      today,
      true,
      src.exclusions,
    ).accounts.find((a) => a.domain === "orchard.example")!;
  const a = src.input.accounts[0];
  src.input.accounts.push({ ...a, domain: "orchard-two.example" });
  assert.ok(group().hold);
  assert.ok(!group().draftable);
  src.input.accounts.pop();
  src.data.links.push({
    a: a.name,
    b: "Parent",
    kind: "subsidiary",
    source: a.source,
    note: "Check parent first",
  });
  assert.ok(!group().ready && !group().draftable);
  a.group = "Resolved legal buyer";
  assert.ok(group().ready);
  src.input.accounts.push({
    ...a,
    name: "Subsidiary",
    domain: "child.example",
  });
  assert.ok(group().hold);
});
test("contact waterfall declines unverified, mismatched, stale, ambiguous and suppressed recipients", async (t) => {
  const { src } = await fixture(t);
  const c = src.input.contacts[0];
  const run = (v: (typeof c)[]) => waterfall(v, today, new Set())[0];
  assert.equal(run([c]).workEmail, c.email);
  const anonymous = {
    ...c,
    email: undefined,
    verifiedOn: undefined,
    profile: undefined,
  };
  const collision = waterfall([anonymous, { ...anonymous }], today, new Set());
  assert.equal(collision.length, 2);
  assert.ok(
    collision.every(
      (x) => x.role === "unknown" && x.reason === "Conflicting identity",
    ),
  );
  const exact = waterfall([c, { ...c }], today, new Set());
  assert.equal(exact.length, 1);
  assert.equal(exact[0].workEmail, c.email);
  for (const item of [
    { ...c, email: "person@elsewhere.example" },
    { ...c, verifiedOn: "2024-04-01" },
    { ...c, roleVerified: false },
    { ...c, checked: "2025-11-20" },
  ])
    assert.equal(run([item]).workEmail, undefined);
  assert.equal(
    run([c, { ...c, email: "different@orchard.example" }]).reason,
    "Conflicting identity",
  );
  assert.equal(run([c, { ...c, blocked: true }]).role, "unknown");
  assert.equal(run([c, { ...c, title: "Former COO" }]).workEmail, undefined);
  assert.equal(waterfall([c], today, new Set([c.email!]))[0].role, "unknown");
});
test("opt-outs and explicit permissions apply to their purpose, expiry and exact address", async (t) => {
  const { src } = await fixture(t);
  const i = src.input,
    c = i.contacts[0];
  const eligible = () => allowed(i, c.email!, c.domain, "email", today);
  assert.ok(eligible());
  assert.ok(!allowed(i, c.email!, c.domain, "linkedin", today));
  i.suppressionsChecked = "2026-01-01";
  assert.ok(!eligible());
  i.suppressionsChecked = today;
  i.permissions.push({
    ...i.permissions[0],
    domain: "alias.example",
    status: "withdrawn",
  });
  assert.ok(
    !eligible(),
    "A withdrawal follows the address on the same channel",
  );
  i.permissions.pop();
  i.permissions.push({ ...i.permissions[0], status: "withdrawn" });
  assert.ok(!eligible());
  i.permissions.pop();
  i.permissions[0].expires = "2026-11-01";
  assert.ok(!eligible());
});
test("crosswalk requires exact, unique identities and excludes ambiguous edges", async (t) => {
  const { src } = await fixture(t);
  const [team, sales] = src.snapshots;
  sales.people.push({ ...team.people[0], id: "other" });
  assert.equal(crosswalk([team, sales])?.contactPairs, 1);
  team.people.push({ ...team.people[0], id: "other-team" });
  const overlap = crosswalk(src.snapshots);
  assert.equal(overlap?.contactPairs, 0);
  assert.equal(overlap?.ambiguousContacts, 1);
});
test("personal email overrides stay bound to evidence and the selected buyer", async (t) => {
  const { src, dir, b } = await fixture(t);
  const a = b.map.accounts.find((r) => r.draftable)!;
  src.input.edits = [
    {
      domain: a.domain,
      subject: "Example",
      person: a.buyer!.name,
      first: "Custom copy",
      second: "Custom follow-up",
      call: "Custom opener",
      at: a.signal!.at,
      source: a.signal!.source,
    },
  ];
  const edited = await brief(dir, src);
  assert.match(edited.drafts[0].first, /Custom copy/);
  assert.notEqual(edited.drafts[0].version, b.drafts[0].version);
  src.input.edits[0].person = "Former leader";
  assert.equal((await brief(dir, src)).drafts.length, 0);
  src.input.edits[0].person = a.buyer!.name;
  src.input.edits[0].at = "2026-03-04";
  assert.equal((await brief(dir, src)).drafts.length, 0);
});
