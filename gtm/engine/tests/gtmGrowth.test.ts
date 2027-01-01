import test from "node:test";
import assert from "node:assert/strict";
import { fixture, now, reason, response, today, uuid } from "./gtmFixture.ts";
import { brief } from "../lib/gtm/brief.ts";
import { attribution } from "../lib/gtm/attribution.ts";
import { revenue } from "../lib/gtm/revenue.ts";
import { plan } from "../lib/gtm/plan.ts";
import { deliver } from "../lib/gtm/deliver.ts";
import { operations } from "../lib/gtm/operations.ts";
import { readPosts } from "../lib/gtm/posts.ts";
import { press } from "../lib/gtm/press.ts";
import { publishLocal } from "../lib/gtm/publishLocal.ts";
import { offerCodes } from "../lib/gtm/offers.ts";
import { followUpQueue } from "../lib/gtm/followUpQueue.ts";
import { campaignResults } from "../lib/gtm/campaignResults.ts";
import { rows } from "../lib/gtm/normalize.ts";
import { inputSchema } from "../lib/gtm/schema.ts";

test("only music buyers can enter work, even with high priority, an existing contact, or an explicit offer", async (t) => {
  const { dir, src } = await fixture(t);
  const owner = src.input.accounts.find((x) => x.segment === "executives")!;
  src.input.signals.push({ ...src.input.signals[0], domain: owner.domain });
  src.input.contacts.push({ ...src.input.contacts[0], domain: owner.domain });
  assert.equal(
    (await brief(dir, src)).drafts.length,
    0,
    "An address claimed by two employers is unsafe",
  );
  src.input.contacts.at(-1)!.email = "june@scale.example";
  const b = await brief(dir, src);
  assert.equal(b.map.excluded, 2);
  assert.equal(b.counts.domains, 2);
  assert.equal(b.drafts.length, 1);
  assert.ok(b.map.accounts.every((a) => a.music));
  assert.equal(
    b.lists.selected.some((a) => a.domain === owner.domain),
    false,
  );
  assert.throws(() => inputSchema.parse({ priority: "balanced" }));
  src.input.signals = [
    { ...src.input.signals[0], kind: "visitor", fact: "Viewed the homepage." },
  ];
  assert.equal((await brief(dir, src)).drafts.length, 0);
  src.input.signals[0].kind = "growth";
  src.input.signals[0].fact = "Entered a new commercial music library.";
  const example = await brief(dir, src);
  assert.equal(example.drafts[0].angle, "library");
  publishLocal(dir, src, example);
  for (const code of offerCodes)
    assert.ok(dir.has("example-" + code + ".html"));
});
test("a reviewed deal needs the same company and stage, plus a check for tasks on related records", async (t) => {
  const { dir, src } = await fixture(t),
    sales = src.snapshots[1];
  const r = {
    ...reason,
    action: "task",
    workspace: "sales",
    object: "deals",
    record: "deal",
    owner: uuid,
    content: "Check the buyer and proposal",
    deadline: "2026-11-24T12:00:00Z",
  };
  const run = async () => plan(r, await brief(dir, src), src, [], now);
  assert.deepEqual((await run()).blockers, []);
  sales.tasks.push({
    id: "task",
    done: false,
    linked: ["fund"],
    due: "2026-11-19",
  });
  assert.ok((await run()).blockers.some((x) => x.includes("company")));
  const pending = rows(followUpQueue(await brief(dir, src)), [
    "related_record",
    "related_task_due",
  ]);
  assert.match(pending[0].related_record, /company\/fund\/overview$/);
  assert.equal(pending[0].related_task_due, "2026-11-19");
  sales.people.push({ id: "casey", emails: [], unsubscribed: false });
  sales.deals[0].people = ["casey"];
  sales.tasks[0].linked = ["casey"];
  const contact = rows(followUpQueue(await brief(dir, src)), ["task"])[0];
  assert.equal(contact.task, "Check related task first");
  assert.match(contact.related_record, /person\/casey\/overview$/);
  sales.tasks = [];
  sales.deals[0].stage = "Discovery";
  assert.ok((await run()).blockers.length);
  sales.deals[0].company = "changed";
  assert.equal((await brief(dir, src)).counts.sales, 0);
  assert.equal((await brief(dir, src)).outside.openDeals, 1);
});
test("a native lead is distinct from a qualified deal, proposals, signed fees and return on spend", async (t) => {
  const { dir, src } = await fixture(t);
  const rowsFor = async () =>
    rows(campaignResults(await brief(dir, src)), [
      "native_leads",
      "qualified",
      "cost_per_qualified_minor",
      "proposals",
      "meetings_held",
      "tracking_complete",
      "cash_return_on_spend",
    ])[0];
  const tracked = await rowsFor();
  assert.equal(tracked.cash_return_on_spend, "5");
  assert.equal(tracked.services_net_cash_minor, "100000");
  assert.equal(tracked.cost_per_qualified_minor, "20000");
  assert.equal(tracked.qualified, "1");
  assert.equal(tracked.proposals, "1");
  assert.equal(tracked.meetings_held, "1");
  src.input.performance[0].complete = false;
  const incomplete = await rowsFor();
  assert.equal(incomplete.tracking_complete, "false");
  assert.equal(incomplete.native_leads, "1");
  assert.equal(incomplete.services_net_cash_minor, "");
  for (const key of [
    "qualified",
    "cost_per_qualified_minor",
    "proposals",
    "meetings_held",
    "cash_return_on_spend",
  ])
    assert.equal(incomplete[key], "");
});
const contract = {
  id: "r1",
  deal: "deal",
  line: "Advisory",
  kind: "retainer",
  amount: 500000,
  currency: "USD",
  source: "Executed SOW, section 2",
  terms: "Monthly engagement",
  signed: "2026-09-15",
  starts: "2026-10-01",
  checked: today,
};
function reviewWin(
  dir: Awaited<ReturnType<typeof fixture>>["dir"],
  stage: string,
  checked = today,
) {
  const [review] = dir.get("focus.json") as {
    stage: string;
    checked: string;
  }[];
  dir.save("focus.json", [{ ...review, stage, checked }]);
}

test("a signed agreement requires a current review matching the exact winning stage", async (t) => {
  const { dir, src } = await fixture(t);
  src.snapshots[1].deals[0].stage = "Won";
  dir.save("agreements.json", [contract]);
  // A proposal review and a different won stage are both mismatches.
  await assert.rejects(brief(dir, src), /Refresh focus/);
  reviewWin(dir, "Closed Won");
  await assert.rejects(brief(dir, src), /Refresh focus/);
  reviewWin(dir, "Won", "2026-10-20");
  await assert.rejects(brief(dir, src), /Refresh focus/);
  reviewWin(dir, "Won", "2026-10-21");
  assert.equal((await brief(dir, src)).signed.totals[0].mrr, contract.amount);
});

test("retainer end, amendment, fixed scope, one-time and unknown acquisition separate from cash", async (t) => {
  const { dir, src } = await fixture(t);
  const rows = [
    { ...contract, ends: "2026-10-31" },
    {
      ...contract,
      id: "r2",
      amount: 875000,
      starts: "2026-11-01",
      signed: "2026-11-01",
    },
    {
      ...contract,
      id: "r3",
      line: "Build",
      kind: "fixed",
      amount: 1640000,
      conditional: 120000,
      starts: "2026-11-01",
      signed: "2026-11-01",
      ends: "2027-01-31",
    },
    {
      ...contract,
      id: "r4",
      line: "One-off",
      kind: "one-time",
      amount: 100000,
      currency: "EUR",
      signed: "2026-11-02",
      starts: "2026-11-02",
    },
  ];
  dir.save("agreements.json", rows);
  await assert.rejects(brief(dir, src), /marked won/);
  src.snapshots[1].deals[0].stage = "Won 🎉";
  reviewWin(dir, "Won 🎉");
  const b = await brief(dir, src);
  const [usd, eur] = b.signed.totals;
  assert.deepEqual(
    [usd.mrr, usd.arr, usd.last, usd.netChange, usd.uncredited],
    [875000, 10500000, 500000, 375000, 875000],
  );
  assert.equal(usd.projectFees, 1640000);
  assert.equal(usd.conditional, 120000);
  assert.equal(eur.mrr, 0);
  assert.equal(eur.projectFees, 100000);
  assert.equal(b.funnel.campaigns[0].mrr, null);
  assert.equal(b.funnel.net[0].net, 100000);
  const stopped = revenue([rows[0]], today, b.book, b.funnel).totals[0];
  assert.equal(stopped.mrr, 0);
  assert.equal(stopped.changes[0].type, "Ended");
  assert.throws(
    () => revenue([rows[0], rows[0]], today, b.book, b.funnel),
    /Duplicate/,
  );
  assert.throws(
    () => revenue([contract, rows[1]], today, b.book, b.funnel),
    /Overlapping/,
  );
  assert.throws(
    () =>
      revenue(
        [{ ...contract, signed: "2027-01-01", checked: "2027-01-01" }],
        today,
        b.book,
        b.funnel,
      ),
    /Future/,
  );
  assert.throws(
    () => revenue([{ ...contract, kind: "fixed" }], today, b.book, b.funnel),
    /validation/,
  );
});
test("only a linked win and earlier source earn campaign MRR, never reported lead counts", async (t) => {
  const { dir, src } = await fixture(t);
  src.snapshots[1].deals[0].stage = "Won";
  reviewWin(dir, "Won");
  const b = await brief(dir, src);
  const a = attribution(
    src.input.events.map((e) => ({ ...e, deal: "deal" })),
    src.input.performance,
    today,
  );
  const r = revenue(
    [{ ...contract, signed: "2026-11-14", starts: "2026-11-15" }],
    today,
    b.book,
    a,
  );
  assert.equal(r.campaigns[0].mrr, 500000);
  assert.equal(r.campaigns[0].arr, 6000000);
  assert.equal(r.totals[0].uncredited, 0);
  assert.equal(revenue([contract], today, b.book, a).campaigns[0].mrr, null);
});

const host = "www.wmg.com";
const item = {
  id: 22,
  date_gmt: "2026-11-16T14:00:00",
  title: {
    rendered: "Orchard Rights signs a publishing &#038; licensing deal",
  },
  link: "https://www.wmg.com/news/example",
};
const feed = (items: unknown[], total = items.length, pages = 1) =>
  new Response(JSON.stringify(items), {
    headers: { "x-wp-total": String(total), "x-wp-totalpages": String(pages) },
  });
test("scanned stories are separate from scored facts and have version-bound editorial review", async (t) => {
  const { dir, src } = await fixture(t);
  src.input.signals = [];
  src.news = await press(
    { hosts: [host] },
    src.input.accounts,
    today,
    async () =>
      feed([
        item,
        { ...item, id: 23, link: "https://outside.example/item" },
        {
          ...item,
          id: 24,
          title: { rendered: "Orchard Rights acquires Moor Fund" },
        },
      ]),
  );
  assert.equal(src.news.scanned, 3);
  assert.equal(src.news.items.length, 2);
  const m = src.news.items.find((x) => x.domains.length === 1)!;
  assert.match(m.headline, / & /);
  assert.equal((await brief(dir, src)).counts.signal, 0);
  const review = {
    id: m.id,
    version: m.version,
    reviewer: "Analyst",
    at: now.toISOString(),
    state: "accepted",
    note: "The company announced a new licensing partner.",
  };
  await assert.rejects(
    brief(dir, src, [{ ...review, note: "ok" }]),
    /verified fact/,
  );
  const b = await brief(dir, src, [review]);
  assert.equal(b.counts.signal, 1);
  assert.equal(b.drafts[0].angle, "clearance");
  const ambiguous = src.news.items.find((x) => x.domains.length > 1)!;
  await assert.rejects(
    brief(dir, src, [
      { ...review, id: ambiguous.id, version: ambiguous.version },
    ]),
    /superseded/,
  );
});
test("news pagination and aliases fail closed when incomplete or repeated", async (t) => {
  const { src } = await fixture(t);
  const list = src.input.accounts;
  await assert.rejects(
    press({ hosts: [host] }, list, today, async () => feed([item], 2, 2)),
    /Overlapping/,
  );
  await assert.rejects(
    press({ hosts: [host] }, list, today, async () => feed([item], 2)),
    /Missing news/,
  );
  await assert.rejects(
    press(
      {
        hosts: [host],
        aliases: [{ domain: "unrelated.example", terms: ["Orchard"] }],
      },
      list,
      today,
    ),
    /researched/,
  );
});

test("a LinkedIn submission must use the pinned company and cannot be replayed or silently cross-posted", async (t) => {
  const { dir, src, b } = await fixture(t),
    asset = b.assets[0],
    company = 42;
  const r = {
    ...reason,
    action: "post",
    account: company,
    username: "Example Label",
    mode: "publish",
    concept: asset.id,
  };
  assert.ok(plan(r, b, src, [], now).blockers.length);
  b.reviews.push({
    id: asset.id,
    version: asset.reviewVersion,
    at: now.toISOString(),
    state: "accepted",
    note: "Ready",
    reviewer: "Reviewer",
  });
  const p = plan(r, b, src, [], now);
  assert.deepEqual(p.blockers, []);
  assert.equal(p.context.funnel, asset.funnel);
  assert.equal(p.context.sourceFunnel, "F11");
  assert.equal(p.context.campaign, asset.campaign);
  assert.equal(p.payload.is_draft, false);
  assert.equal(p.payload.use_queue, false);
  const draftPlan = plan({ ...r, mode: "draft" }, b, src, [], now);
  const acceptedDraft = {
    key: draftPlan.key,
    version: draftPlan.version,
    actor: "Tester",
    action: "post",
    target: draftPlan.target,
    content: draftPlan.content,
    context: draftPlan.context,
    tag: draftPlan.tag,
    at: now.toISOString(),
    state: "accepted" as const,
  };
  assert.notEqual(draftPlan.key, p.key);
  assert.equal(plan(r, b, src, [acceptedDraft], now).blockers.length, 0);
  assert.ok(
    plan({ ...r, mode: "draft" }, b, src, [acceptedDraft], now).blockers.length,
  );
  assert.ok(
    plan(r, b, src, [{ ...acceptedDraft, state: "uncertain" }], now).blockers
      .length,
  );
  dir.save("preview.json", p);
  const env = {
    GTM_POSTBRIDGE_WRITE_TOKEN: "test",
    GTM_POSTBRIDGE_COMPANY_ID: "42",
  };
  const connection = {
    id: 42,
    platform: "linkedin",
    username: r.username,
    needs_reconnect: false,
  };
  const posted = { ...p.payload, id: "post-01", media: null };
  await assert.rejects(
    deliver(
      dir,
      b,
      src,
      r,
      p.version,
      env,
      async () => response({ ...connection, id: 41 }),
      now,
    ),
    /Unexpected LinkedIn/,
  );
  let posts = 0;
  await deliver(
    dir,
    b,
    src,
    r,
    p.version,
    env,
    async (url, init) => {
      if (init?.method !== "POST") return response(connection);
      assert.equal(String(url), "https://api.post-bridge.com/v1/posts");
      posts++;
      return response(posted);
    },
    now,
  );
  const log = operations(dir);
  assert.ok(plan({ ...r, mode: "draft" }, b, src, log, now).blockers.length);
  assert.equal(posts, 1);
  const read = async (data: unknown[], post: unknown = posted) =>
    readPosts(log, today, "42", "test", async (url) =>
      response(
        String(url).includes("post-results")
          ? { meta: { total: data.length }, data }
          : post,
      ),
    );
  assert.equal((await read([])).items[0].state, "pending");
  assert.equal(
    (await read([], { ...posted, caption: "Different" })).items[0].state,
    "changed",
  );
  const result = {
    post_id: posted.id,
    social_account_id: 42,
    success: true,
    platform_data: { url: "https://www.linkedin.com/posts/example" },
  };
  assert.equal((await read([result])).items[0].state, "published");
  assert.equal(
    (
      await read([
        { ...result, platform_data: { url: "https://tracker.example/path" } },
      ])
    ).items[0].url,
    undefined,
  );
  await assert.rejects(
    read([{ ...result, social_account_id: 33 }]),
    /Unexpected account/,
  );
});
test("a used Meta audience cannot accumulate previously eligible participants", async (t) => {
  const { src, b } = await fixture(t),
    m = b.lists.matches[0];
  b.reviews.push({
    id: "match-meta",
    version: m.version,
    at: now.toISOString(),
    state: "accepted",
    note: "Ready",
    reviewer: "Analyst",
  });
  const r = {
    ...reason,
    action: "meta-match",
    account: "123",
    audience: "321",
    version: "v26.0",
    termsConfirmed: true,
    emptyDedicatedAudience: true,
  };
  assert.deepEqual(plan(r, b, src, [], now).blockers, []);
  const log = [
    {
      key: "1".repeat(64),
      version: "2".repeat(64),
      at: now.toISOString(),
      action: r.action,
      state: "accepted" as const,
      actor: r.actor,
      tag: "older",
      target: "123/321",
    },
  ];
  assert.ok(
    plan(r, b, src, log, now).blockers.some((x) =>
      x.includes("empty audience"),
    ),
  );
});

test("optional service goal accounts for future signed starts and ends without assuming a target or currency conversion", async (t) => {
  const { dir, src } = await fixture(t);
  src.snapshots[1].deals[0].stage = "Won";
  reviewWin(dir, "Won");
  dir.save("agreements.json", [
    { ...contract, ends: "2026-11-30" },
    { ...contract, id: "r2", starts: "2026-12-01", amount: 650000 },
  ]);
  assert.equal((await brief(dir, src)).signed.goal, undefined);
  src.input.goal = { currency: "USD", by: "2026-12-31", mrr: 1000000 };
  const signed = (await brief(dir, src)).signed;
  assert.equal(signed.totals[0].mrr, 500000);
  assert.deepEqual(signed.goal, {
    ...src.input.goal,
    arr: 12000000,
    atGoal: 650000,
    gap: 350000,
    past: false,
  });
  src.input.goal.mrr = 500000;
  assert.equal((await brief(dir, src)).signed.goal?.gap, 0);
  src.input.goal.currency = "EUR";
  assert.equal((await brief(dir, src)).signed.goal?.gap, null);
});
