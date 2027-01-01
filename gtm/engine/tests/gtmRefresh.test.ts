import test from "node:test";
import assert from "node:assert/strict";
import { fixture, today, now, reason } from "./gtmFixture.ts";
import { brief } from "../lib/gtm/brief.ts";
import { plan } from "../lib/gtm/plan.ts";
import { applyEvidence, checkEvidence } from "../lib/gtm/evidence.ts";
import { website } from "../lib/gtm/website.ts";
import { inquiries } from "../lib/gtm/inquiries.ts";
import { readStripe } from "../lib/gtm/stripe.ts";

test("only public same-company source text renews the dated evidence, no hold or role promotion", async (t) => {
  const { src } = await fixture(t);
  const a = {
    ...src.input.accounts[0],
    fact: "This group administers music & recording rights worldwide.",
    checked: "2026-07-01",
  };
  const content = (raw: string) =>
    new Response(raw, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  const valid = await checkEvidence([a], today, async (url, opts) => {
    assert.equal(opts?.redirect, "manual");
    assert.equal(new URL(String(url)).hostname, a.domain);
    return content(
      "<p>This group administers <b>Music</b> &amp; recording rights worldwide.</p>",
    );
  });
  assert.equal(valid[0].state, "current");
  const localized = { ...a, source: a.source.split("?")[0] + "?lang=en" };
  assert.equal(
    (
      await checkEvidence([localized], today, async () =>
        content("<p>" + a.fact + "</p>"),
      )
    )[0].state,
    "current",
  );
  for (const style of [
    "display: none!important",
    "visibility:hidden",
    "Display:/**/None",
  ]) {
    assert.equal(
      (
        await checkEvidence([a], today, async () =>
          content('<div style="' + style + '">' + a.fact + "</div>"),
        )
      )[0].state,
      "changed",
    );
  }
  const swapped = { ...a, fact: "Unsubstantiated assertion" };
  assert.equal(applyEvidence([swapped], valid, today).renewed, 0);
  assert.equal(applyEvidence([a], valid, today).renewed, 1);
  assert.equal(a.checked, today);
  assert.equal(
    (
      await checkEvidence([a], today, async () =>
        content("<script>" + a.fact + "</script>"),
      )
    )[0].state,
    "changed",
  );
  let calls = 0;
  const checks = await checkEvidence(
    [a, { ...a, status: "hold" }, { ...a, segment: "executives" }],
    today,
    async () => {
      calls++;
      return new Response(null, {
        status: 302,
        headers: { location: "https://unrelated.example/" },
      });
    },
  );
  assert.equal(checks.length, 1);
  assert.equal(calls, 1);
  assert.equal(checks[0].state, "review");
  const held = { ...a, status: "hold" as const };
  assert.equal(applyEvidence([held], valid, today).renewed, 0);
});

test("Vercel uses 30 closed UTC days, repeated by keys and a full count check. Unknown receipts stay unknown", async () => {
  const get = async (path: string) => {
    const u = new URL(path, "https://api.vercel.com"),
      by = u.searchParams.getAll("by").join();
    assert.equal(u.pathname, "/v1/query/web-analytics/events/aggregate");
    assert.equal(u.searchParams.get("since"), "2026-10-21T00:00:00.000Z");
    assert.equal(u.searchParams.get("until"), "2026-11-19T23:59:59.999Z");
    const row = { eventName: "inquiry_submitted", count: 2, visitors: 1 };
    if (by === "day,eventName")
      return { data: [{ ...row, timestamp: "2026-11-12T00:00:00.000Z" }] };
    if (by === "eventData/submission_id,requestPath")
      return {
        data: [
          {
            "eventData/submission_id": "a".repeat(64),
            requestPath: "/contact",
            count: 1,
          },
          {
            "eventData/submission_id": "not-an-id",
            requestPath: "/contact",
            count: 1,
          },
        ],
      };
    if (by === "eventName" || by === "eventData/source,eventName")
      return { data: [row] };
    return { data: [] };
  };
  const snapshot = await website("prj_example", "team_9", today, get);
  assert.equal(snapshot.receipts.length, 1);
  assert.equal(snapshot.forms[0].path, "Unknown");
  assert.equal(inquiries(undefined, [], snapshot).unaccounted, 1);
  await assert.rejects(
    website("prj_example", "team_9", today, (p) =>
      p.includes("by=day") ? Promise.resolve({ data: [] }) : get(p),
    ),
    /differ/,
  );
  await assert.rejects(
    website("prj_example", "team_9", today, async () => ({
      data: Array(100).fill({}),
    })),
    /truncation/,
  );
  await assert.rejects(website("bad", "team_9", today, get), /project/);
});
test("an active CRM match needs a recent account-owner check for contact and company targeting", async (t) => {
  const { src, dir } = await fixture(t),
    domain = "orchard.example";
  src.snapshots[0].companies.push({
    id: "existing",
    name: "Orchard Rights",
    domains: [domain],
    owner: true,
    stage: "Research",
  });
  const held = await brief(dir, src);
  assert.equal(held.counts.eligible, 0);
  assert.equal(held.lists.selected.length, 0);
  assert.equal(held.drafts.length, 1);
  const a = held.map.accounts.find((x) => x.domain === domain)!;
  src.input.ownerReviews = [
    {
      domain,
      version: a.ownerVersion,
      reviewer: "Example",
      source: "Confirmed with owner",
      checked: today,
      state: "clear",
    },
  ];
  const clear = await brief(dir, src);
  assert.equal(clear.counts.eligible, 1);
  assert.equal(clear.lists.selected.length, 1);
  src.snapshots[0].companies.at(-1)!.stage = "Conversation";
  assert.equal((await brief(dir, src)).counts.eligible, 0);
  src.snapshots[0].companies.at(-1)!.stage = "Research";
  const current = src.input.ownerReviews[0];
  const earlier = { ...current, checked: "2026-11-19" };
  const hold = { ...current, state: "hold" as const };
  for (const history of [
    [hold, earlier],
    [earlier, hold],
    [hold, current],
    [current, hold],
    [{ ...current, version: "a".repeat(64) }, current],
    [{ ...current, checked: "2026-11-21" }, current],
    [{ ...current, checked: "2026-10-01" }],
  ]) {
    src.input.ownerReviews = history;
    const report = await brief(dir, src);
    assert.equal(report.counts.eligible, 0);
    assert.equal(report.lists.selected.length, 0);
  }
  src.input.ownerReviews = [current, { ...earlier, state: "hold" }];
  assert.equal((await brief(dir, src)).counts.eligible, 1);
});
test("owner review versions depend on the relationship set, independent of workspace order", async (t) => {
  const { src, dir } = await fixture(t);
  const domain = "orchard.example";
  for (const snapshot of src.snapshots)
    snapshot.companies.push({
      id: "buyer",
      domains: [domain],
      name: "Orchard Rights",
      owner: true,
    });
  const version = async () =>
    (await brief(dir, src)).map.accounts.find((a) => a.domain === domain)!
      .ownerVersion;
  const earlier = await version();
  src.snapshots.reverse();
  assert.equal(await version(), earlier);
  src.snapshots[0].companies.at(-1)!.stage = "Conversation";
  assert.notEqual(await version(), earlier);
});
test("unconfirmed service requests are triage-only even after an initial review", async (t) => {
  const { src, dir } = await fixture(t);
  src.reviews = [
    {
      note: "note",
      checked: today,
      disposition: "build",
      reason: "Scope remains uncertain",
    },
  ];
  const b = await brief(dir, src);
  assert.ok(
    plan(
      {
        ...reason,
        action: "admit",
        owner: "11111111-1111-4111-8111-111111111111",
        note: "note",
      },
      b,
      src,
      [],
      now,
    ).blockers.length,
  );
});
test("a Stripe payment with the py prefix is reconciled through the charge endpoint and full refund list", async () => {
  const row = {
    charge: "py_example1",
    journey: "example",
    deal: "d",
    product: "services",
  };
  const events = await readStripe([row], "test", true, async (url) => {
    const lookup = String(url).endsWith("/charges/py_example1");
    if (!lookup) assert.match(String(url), /refunds\?charge=py_example1/);
    return Response.json(
      lookup
        ? {
            id: row.charge,
            status: "succeeded",
            captured: true,
            disputed: false,
            paid: true,
            livemode: true,
            created: 1795100000,
            currency: "usd",
            amount_captured: 100000,
            amount_refunded: 0,
          }
        : { data: [], has_more: false },
    );
  });
  assert.equal(events.length, 1);
  assert.equal(events[0].amount, 100000);
});

test("website failure categories and source totals stay separate, reconciled and allowlisted", async () => {
  const get = async (path: string) => {
    const by = new URL(path, "https://api.vercel.com").searchParams
      .getAll("by")
      .join();
    const failed = { eventName: "inquiry_failed", count: 1, visitors: 1 };
    if (by === "eventName") return { data: [{ ...failed, count: 2 }] };
    if (by === "day,eventName")
      return {
        data: [{ ...failed, timestamp: "2026-11-12T00:00:00.000Z", count: 2 }],
      };
    if (by === "eventData/source,eventName")
      return {
        data: [
          { ...failed, "eventData/source": "/contact" },
          { ...failed, "eventData/source": "private@example.org" },
        ],
      };
    if (by === "eventData/reason,eventData/failure_kind")
      return {
        data: [
          {
            ...failed,
            "eventData/reason": "rejected",
            "eventData/failure_kind": "invalid_request",
          },
          {
            ...failed,
            "eventData/reason": "rejected",
            "eventData/failure_kind": "private@example.org",
          },
        ],
      };
    return { data: [] };
  };
  const read = (f: typeof get) => website("prj_example", "team_9", today, f);
  const data = await read(get);
  assert.equal(data.forms[0].path, "/contact");
  assert.equal(data.failures[0].detail, "invalid_request");
  assert.equal(data.failures[1].detail, undefined);
  assert.doesNotMatch(JSON.stringify(data), /private@/);
  await assert.rejects(
    read((p) =>
      p.includes("source") ? Promise.resolve({ data: [] }) : get(p),
    ),
    /Form sources/,
  );
  await assert.rejects(
    read((p) =>
      p.includes("failure_kind") ? Promise.resolve({ data: [] }) : get(p),
    ),
    /Failure reasons/,
  );
});
