import assert from "node:assert/strict";
import test from "node:test";
import { existsSync } from "node:fs";
import { fixture, response, today } from "./gtmFixture.ts";
import { brief } from "../lib/gtm/brief.ts";
import { attribution } from "../lib/gtm/attribution.ts";
import { inquiries } from "../lib/gtm/inquiries.ts";
import { readStripe } from "../lib/gtm/stripe.ts";
import { readInsights } from "../lib/gtm/insights.ts";
import { eventSchema } from "../lib/gtm/schema.ts";
import { readAttio } from "../lib/gtm/attio.ts";
import { decisions } from "../lib/gtm/decisions.ts";

const site = (name: string) =>
  import(
    new URL("../../../lib/attribution/" + name + ".ts", import.meta.url).href
  );
const stripeCharge = {
  id: "ch_one",
  created: Date.parse("2026-11-17T01:00:00Z") / 1000,
  paid: true,
  captured: true,
  disputed: false,
  status: "succeeded",
  amount_captured: 300000,
  amount_refunded: 50000,
  currency: "usd",
  livemode: true,
};
const stripeLink = {
  charge: stripeCharge.id,
  deal: "deal",
  journey: "sales-1",
  product: "services",
};
const refund = {
  id: "re_one",
  charge: "ch_one",
  status: "succeeded",
  currency: "usd",
  amount: 50000,
  created: stripeCharge.created + 86400,
};
const stripeMock: typeof fetch = async (url) =>
  String(url).includes("/refunds?")
    ? response({ data: [refund], has_more: false })
    : response(stripeCharge);

test("every creative survives the real site's parser and CRM label bounds", async (t) => {
  const { b } = await fixture(t);
  const { parseAcquisitionTags } = await site("parseAcquisitionTags");
  const { inquiryMessageWithContext } = await site("inquiryMessageWithContext");
  const urls = new Set<string>();
  for (const asset of b.assets)
    for (const [channel, href] of Object.entries(asset.urls)) {
      const u = new URL(href);
      assert.equal(u.pathname, asset.path);
      assert.ok(
        existsSync(
          new URL("../../../app" + u.pathname + "/page.tsx", import.meta.url),
        ),
      );
      assert.equal(u.protocol, "https:");
      assert.ok(["rights", "funds"].includes(asset.audience));
      const tags = parseAcquisitionTags(u.search);
      assert.equal(
        tags.utm_source,
        channel === "organic" ? "linkedin" : channel,
      );
      assert.equal(tags.utm_content, asset.id);
      const msg = inquiryMessageWithContext("Need a workflow", u.pathname, {
        first: tags,
        current: tags,
      });
      assert.match(msg, /First visit source: /);
      assert.doesNotMatch(msg, /…/);
      assert.ok(msg.includes("campaign=" + asset.campaign));
      assert.ok(msg.includes("content=" + asset.id));
      urls.add(href);
    }
  assert.equal(urls.size, 40);
});
test("website → captured note → reviewed deal → Stripe payment and refund, with distinct first and assist credit", async (t) => {
  const { dir, b, src } = await fixture(t);
  const { parseAcquisitionTags } = await site("parseAcquisitionTags");
  const { inquiryMessageWithContext } = await site("inquiryMessageWithContext");
  const asset = b.assets[0],
    tags = (url: string) => parseAcquisitionTags(new URL(url).search);
  const id = "b".repeat(64);
  const message =
    inquiryMessageWithContext("Trace our royalties", asset.path, {
      first: tags(asset.urls.linkedin),
      current: tags(asset.urls.google),
    }) +
    "\nSubmission ID: " +
    id;
  const lists = Object.keys(src.snapshots[0].lists);
  const requests: string[] = [];
  const crm = await readAttio("team", "fixture", "team", async (url, init) => {
    const u = new URL(String(url));
    requests.push(u.pathname);
    assert.equal(u.origin, "https://api.attio.com");
    assert.equal(init?.redirect, "error");
    if (init?.method === "POST") assert.ok(u.pathname.endsWith("/query"));
    if (u.pathname.endsWith("/self"))
      return response({ workspace_slug: "team", workspace_id: "team-id" });
    if (u.pathname.endsWith("/lists"))
      return response({ data: lists.map((api_slug) => ({ api_slug })) });
    if (u.pathname.endsWith("/notes") && u.searchParams.get("offset") === "0")
      return response({
        data: [
          {
            id: { note_id: "note" },
            parent_object: "people",
            parent_record_id: "example",
            created_at: "2026-11-10T04:00:00Z",
            title: "Advisory Inquiry: Example",
            content_plaintext: message,
          },
        ],
      });
    return response({ data: [] });
  });
  assert.ok(requests.includes("/v2/notes"));
  assert.equal(crm.website.length, 1);
  assert.ok(!JSON.stringify(crm).includes("Trace our royalties"));
  src.snapshots[0].website = crm.website;
  const deal = src.snapshots[1].deals[0];
  deal.stage = "Won 🎉";
  deal.created = "2026-11-11";
  src.input.events = [];
  src.input.performance = [
    {
      ...src.input.performance[0],
      campaign: asset.campaign,
      creative: asset.id,
      from: "2026-11-01",
      to: "2026-11-11",
    },
  ];
  src.reviews = [
    {
      note: "note",
      disposition: "services",
      checked: "2026-11-11",
      reason: "Reviewed a project brief",
    },
  ];
  src.web = {
    query: { since: "2026-11-01T00:00:00Z", until: "2026-11-12T00:00:00Z" },
    data: [{ eventName: "inquiry_submitted", visitors: 1, count: 1 }],
    receipts: [{ id, path: asset.path, count: 1 }],
  };
  dir.save("journeys.json", [
    {
      note: "note",
      deal: deal.id,
      reviewedOn: today,
      evidence: "Manually linked to the verified agreement",
      decisionAt: "2026-11-15T09:00:00Z",
      journey: "sales-1",
      funnel: "F12",
    },
  ]);
  src.staged.set(
    "payments.json",
    await readStripe([stripeLink], "test", true, stripeMock),
  );
  const report = await brief(dir, src);
  assert.equal(report.inbox.reconciliation?.[0].matched, true);
  assert.equal(report.inbox.unaccounted, 0);
  assert.equal(report.funnel.paths[0].first.channel, "linkedin");
  assert.equal(report.funnel.paths[0].assists[0].channel, "google");
  assert.equal(report.funnel.net[0].net, 250000);
  assert.equal(report.funnel.campaigns[0].won, 1);
  assert.equal(report.funnel.campaigns[0].roas, 12.5);
  assert.equal(report.funnel.campaigns[0].net, 250000);
  assert.equal(report.funnel.campaigns[0].qualified, 0);
  const link = (dir.get("journeys.json") as Record<string, string>[])[0];
  const changed = (decisionAt: string) => {
    dir.save("journeys.json", [{ ...link, decisionAt }]);
    return brief(dir, src);
  };
  await changed("2026-11-10T23:45:00-02:00");
  await assert.rejects(changed("2026-11-11T00:15:00+02:00"), /closed deal/);
  await assert.rejects(changed(today + "T23:45:00-02:00"), /closed deal/);
  dir.save("journeys.json", [link]);
  src.snapshots[1].deals[0].stage = "Proposal";
  await assert.rejects(brief(dir, src), /closed deal/);
});
test("unreviewed and repeated submissions do not admit themselves", async (t) => {
  const { src, dir } = await fixture(t);
  const team = src.snapshots[0];
  const fingerprint = "a".repeat(64);
  team.website[0].submission = fingerprint;
  team.website.push({ ...team.website[0], id: "dup" });
  const metrics = {
    query: { since: "2026-11-01T00:00:00Z", until: "2026-11-20T00:00:00Z" },
    data: [{ eventName: "inquiry_submitted", visitors: 1, count: 2 }],
    receipts: [{ id: fingerprint, path: "/contact", count: 1 }],
  };
  const result = inquiries(team, [], metrics);
  assert.equal(result.reconciliation?.[0].matched, false);
  assert.equal(
    result.queue.some((q) => q.actionable),
    false,
  );
  assert.equal(result.unaccounted, 1);
  assert.throws(
    () =>
      inquiries(team, [], {
        ...metrics,
        byDay: [
          {
            timestamp: "2026-11-03T00:00:00Z",
            count: 1,
            eventName: "inquiry_submitted",
          },
        ],
      }),
    /reconcile/,
  );
  dir.save("journeys.json", [
    {
      note: "note",
      journey: "j",
      evidence: "Check",
      reviewedOn: today,
      funnel: "F12",
    },
  ]);
  await assert.rejects(brief(dir, src), /unreviewed/);
});
test("money is distinct from pipeline value and requires an explicit close and complete refund evidence", async (t) => {
  const { src } = await fixture(t);
  const { events, performance: ads } = src.input;
  const paid = events.find((e) => e.kind === "payment")!,
    won = events.find((e) => e.kind === "won")!,
    back = events.find((e) => e.kind === "refund")!;
  for (const change of [
    { product: "software" as const },
    { currency: "EUR" },
  ]) {
    const mixed = attribution(
      [...events, { ...paid, ...change, id: "other", payment: "other-charge" }],
      ads,
      today,
    ).campaigns[0];
    assert.equal(mixed.cashByProduct.length, 2);
    assert.equal(mixed.net, null);
    assert.equal(mixed.roas, null);
  }
  assert.equal(attribution(events.slice(0, 8), ads, today).net.length, 0);
  assert.equal(attribution([paid], ads, today).net.length, 0);
  assert.equal(
    attribution([won, paid, paid, { ...paid, id: "copy" }], ads, today)
      .unknown[0].net,
    paid.amount,
  );
  assert.equal(
    attribution(events, [{ ...ads[0], complete: false }], today).campaigns[0]
      .roas,
    null,
  );
  assert.equal(
    attribution([...events, { ...paid, test: true, id: "mock" }], ads, today)
      .excludedTests,
    1,
  );
  assert.throws(
    () => attribution([paid, { ...paid, amount: 7 }], ads, today),
    /Conflicting event/,
  );
  assert.throws(
    () =>
      attribution([won, paid, { ...paid, id: "p2", amount: 7 }], ads, today),
    /Conflicting payment/,
  );
  assert.throws(
    () => attribution([won, paid, { ...back, amount: 9999999 }], ads, today),
    /Refunds exceed/,
  );
  assert.throws(
    () => attribution([won, { ...won, id: "extra", kind: "lost" }], ads, today),
    /Conflicting deal/,
  );
  assert.throws(
    () =>
      attribution([won, { ...won, id: "extra", deal: "another" }], ads, today),
    /one deal/,
  );
  assert.throws(
    () =>
      attribution(
        [won, { ...won, id: "another", journey: "second" }],
        ads,
        today,
      ),
    /multiple journeys/,
  );
  assert.throws(
    () => attribution(events, [ads[0], ads[0]], today),
    /Overlapping/,
  );
  assert.equal(
    eventSchema.safeParse({ ...events[0], kind: "qualified" }).success,
    false,
  );
});
test("post-close sources are never attributed and unknown outcomes block pause recommendations", async (t) => {
  const { src } = await fixture(t);
  const { events, performance: p } = src.input;
  const delayed = { ...events[0], at: today + "T12:55:00Z" };
  const result = attribution([...events.slice(1), delayed], p, today);
  assert.equal(result.paths[0].first, undefined);
  assert.equal(result.unknown[0].net, 100000);
  assert.equal(result.campaigns[0].decision, "Check tracking");
  const early = { ...p[0], impressions: 100 };
  assert.equal(
    attribution([], [early], today).campaigns[0].decision,
    "Collect more evidence",
  );
  const tired = { ...p[0], reach: 500 };
  assert.equal(
    attribution([], [tired], today).campaigns[0].decision,
    "Rotate creative for review",
  );
});
test("Stripe refuses mixed-mode, duplicate, disputed and partially reconciled receipts", async () => {
  await assert.rejects(
    readStripe([stripeLink, stripeLink], "fixture", true, stripeMock),
    /duplicate/,
  );
  await assert.rejects(
    readStripe([stripeLink], "fixture", false, stripeMock),
    /mode/,
  );
  await assert.rejects(
    readStripe([stripeLink], "fixture", true, async () =>
      response({ ...stripeCharge, disputed: true }),
    ),
    /disputed/,
  );
  await assert.rejects(
    readStripe([stripeLink], "fixture", true, async (u) =>
      String(u).includes("/refunds")
        ? response({ data: [], has_more: false })
        : response(stripeCharge),
    ),
    /reconcile/,
  );
});
test("Meta Insights proves identity, coverage and exact cents, never assumes downstream completion", async () => {
  const item = {
    id: "912",
    campaign: "fall",
    account: "23",
    creative: "transfer",
    from: "2026-10-01",
    to: "2026-10-31",
  };
  const config = { version: "v26.0", ads: [item] };
  const result = {
    ad_id: "912",
    account_id: "23",
    account_currency: "USD",
    date_start: item.from,
    date_stop: item.to,
    impressions: "5123",
    spend: "123.4",
  };
  const [row] = await readInsights(config, "test", today, async (url, init) => {
    assert.ok(!String(url).includes("test"));
    assert.equal(init?.redirect, "error");
    return response({ data: [result] });
  });
  assert.equal(row.spend, 12340);
  assert.equal(row.clicks, null);
  assert.equal(row.complete, false);
  await assert.rejects(
    readInsights(config, "token", today, async () =>
      response({ data: [{ ...result, account_id: "other" }] }),
    ),
  );
  await assert.rejects(
    readInsights(config, "token", today, async () =>
      response({ data: [result], paging: { next: "another" } }),
    ),
    /coverage/,
  );
});
const metaAd = {
  id: "51",
  account: "45",
  campaign: "fall",
  creative: "transfer",
  from: "2026-10-01",
  to: "2026-10-10",
};
function readAdWindows(
  ads: (typeof metaAd)[],
  currencyFor: (id: string) => string = () => "USD",
) {
  return readInsights(
    { version: "v26.0", ads },
    "fixture",
    today,
    async (url) => {
      const u = new URL(String(url));
      const { since, until } = JSON.parse(u.searchParams.get("time_range")!);
      const id = u.pathname.split("/")[2];
      const ad = ads.find((a) => a.id === id && a.from === since)!;
      return response({
        data: [
          {
            ad_id: id,
            account_id: ad.account,
            account_currency: currencyFor(id),
            date_start: since,
            date_stop: until,
            impressions: "100",
            reach: "80",
            spend: "12.15",
            inline_link_clicks: id === "53" ? undefined : "4",
          },
        ],
      });
    },
  );
}
test("two ad sets sharing a creative contribute spend to one buyer cohort", async () => {
  const rows = await readAdWindows([metaAd, { ...metaAd, id: "52" }]);
  const visit = eventSchema.parse({
    id: "visit",
    journey: "buyer",
    kind: "visit",
    basis: "tracked",
    funnel: "F12",
    source: "site",
    at: "2026-10-05T12:00:00Z",
    channel: "meta",
    campaign: "fall",
    creative: "transfer",
  });
  const report = attribution([visit], rows, today);
  assert.equal(report.campaigns.length, 1);
  const [c] = report.campaigns;
  assert.deepEqual(c.journeys, ["buyer"]);
  assert.equal(c.spend, 2430);
  assert.equal(c.impressions, 200);
  assert.equal(c.clicks, 8);
  assert.equal(c.frequency, null);
  assert.equal(c.decision, "Check tracking");
});
test("bridging ad windows combine only overlapping dates and preserve unknown clicks", async () => {
  const rows = await readAdWindows([
    { ...metaAd, id: "52", from: "2026-10-15", to: "2026-10-17" },
    { ...metaAd, id: "53", from: "2026-10-10", to: "2026-10-15" },
    { ...metaAd, from: "2026-10-18", to: "2026-10-20" },
    { ...metaAd, id: "54", creative: "other" },
    metaAd,
  ]);
  const campaigns = attribution([], rows, today).campaigns;
  assert.equal(campaigns.length, 3);
  const [first, second] = campaigns.filter((c) => c.creative === "transfer");
  assert.deepEqual(
    [first.from, first.to, first.clicks, first.reach, first.spend],
    ["2026-10-01", "2026-10-17", null, undefined, 3645],
  );
  assert.deepEqual(
    [second.from, second.to, second.clicks, second.reach, second.spend],
    ["2026-10-18", "2026-10-20", 4, 80, 1215],
  );
});
test("Meta never combines a repeated ad, different accounts or different currencies for the same creative period", async () => {
  await assert.rejects(readAdWindows([metaAd, metaAd]), /non-overlapping/);
  await assert.rejects(
    readAdWindows([metaAd, { ...metaAd, id: "52", account: "46" }]),
    /account or currency/,
  );
  await assert.rejects(
    readAdWindows([metaAd, { ...metaAd, id: "52" }], (id) =>
      id === "52" ? "GBP" : "USD",
    ),
    /account or currency/,
  );
});
test("editorial acceptance is immutable per version and rejects stale decisions", async (t) => {
  const { b, dir, src } = await fixture(t);
  const draft = b.drafts[0];
  const item = {
    id: draft.id,
    version: draft.version,
    at: "2025-04-06T09:00:00Z",
    reviewer: "Test reviewer",
    note: "ok",
    state: "accepted",
  };
  assert.throws(() => decisions(dir, [draft], null), /Review decisions/);
  const approved = await brief(dir, src, [item]);
  assert.equal(approved.reviews.length, 1);
  dir.save("decisions.json", src.staged.get("decisions.json"));
  assert.equal(decisions(dir, [draft], [item]).history.length, 1);
  src.input.sender!.postal = "New address";
  const next = await brief(dir, src);
  assert.equal(next.reviews.length, 0);
  await assert.rejects(brief(dir, src, [item]), /superseded/);
});
