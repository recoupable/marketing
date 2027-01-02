import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fixture, now, reason, response, today, uuid } from "./gtmFixture.ts";
import { brief } from "../lib/gtm/brief.ts";
import { operations } from "../lib/gtm/operations.ts";
import { deliver } from "../lib/gtm/deliver.ts";
import { plan } from "../lib/gtm/plan.ts";
import { inspectMeta } from "../lib/gtm/inspectMeta.ts";
import { checkPlacement } from "../lib/gtm/checkPlacement.ts";
import { hash } from "../lib/gtm/normalize.ts";
import type { Brief } from "../lib/gtm/brief.ts";
const never: typeof fetch = async () => {
  throw Error("unexpected network request");
};
const approve = (b: Brief, id: string, version: string) =>
  b.reviews.push({
    id,
    version,
    at: now.toISOString(),
    reviewer: "Reviewer",
    state: "accepted",
    note: "Approved",
  });
const request = (b: Brief) => ({
  ...reason,
  action: "email",
  draft: b.drafts[0].id,
  step: "first",
  inboxChecked: now.toISOString(),
  noReply: true,
});
const meta = { ...reason, account: "123", version: "v26.0" };

test("exact sender, content, destination, version, permission and a recent inbox check are required", async (t) => {
  const { dir, b, src } = await fixture(t);
  const r = request(b);
  assert.ok(plan(r, b, src, [], now).blockers.length);
  approve(b, b.drafts[0].id, b.drafts[0].version);
  const p = plan(r, b, src, [], now);
  assert.deepEqual(p.blockers, []);
  const draft = b.drafts[0];
  assert.ok(draft.recipient && draft.sender);
  assert.deepEqual(p.payload, {
    from: draft.sender,
    to: [draft.recipient],
    subject: draft.subject,
    text: draft.first,
  });
  assert.ok(plan({ ...r, step: "second" }, b, src, [], now).blockers.length);
  assert.ok(
    plan({ ...r, inboxChecked: today + "T11:00:00Z" }, b, src, [], now).blockers
      .length,
  );
  assert.throws(() =>
    plan({ ...r, to: "alternate@other.example" }, b, src, [], now),
  );
  dir.save("preview.json", p);
  await assert.rejects(
    deliver(dir, b, src, r, "bad", {}, never, now),
    /approval/,
  );
  await assert.rejects(
    deliver(
      dir,
      b,
      src,
      { ...r, reason: "another reason" },
      p.version,
      {},
      never,
      now,
    ),
    /approval/,
  );
  src.input.permissions = [];
  const revoked = await brief(dir, src);
  const blockedDraft = revoked.drafts[0];
  approve(revoked, blockedDraft.id, blockedDraft.version);
  const denied = plan(r, revoked, src, [], now);
  dir.save("preview.json", denied);
  assert.ok(denied.blockers.some((x) => x.includes("contact preferences")));
  assert.ok(
    !denied.blockers.some((x) => x.includes("Review the exact version")),
  );
  await assert.rejects(
    deliver(dir, revoked, src, r, denied.version, {}, never, now),
    /approval/,
  );
  assert.equal(dir.has("operations.json"), false);
});
test("a provider timeout locks replay and a started receipt is on disk before dispatch", async (t) => {
  const { dir, b, src } = await fixture(t);
  const r = request(b);
  approve(b, b.drafts[0].id, b.drafts[0].version);
  const p = plan(r, b, src, [], now);
  dir.save("preview.json", p);
  let calls = 0;
  const fetcher: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(operations(dir)[0].state, "started");
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(init?.redirect, "error");
    throw Error("timeout");
  };
  const run = () =>
    deliver(
      dir,
      b,
      src,
      r,
      p.version,
      { GTM_RESEND_TOKEN: "test" },
      fetcher,
      now,
    );
  await assert.rejects(run(), /uncertain/);
  assert.equal(operations(dir)[0].state, "uncertain");
  await assert.rejects(run(), /approval/);
  assert.equal(calls, 1);
});
test("one accepted first message authorizes no automatic follow-up and a reply stops the sequence", async (t) => {
  const { dir, b, src } = await fixture(t);
  const r = request(b);
  approve(b, b.drafts[0].id, b.drafts[0].version);
  const p = plan(r, b, src, [], now);
  dir.save("preview.json", p);
  const sent = await deliver(
    dir,
    b,
    src,
    r,
    p.version,
    { GTM_RESEND_TOKEN: "test" },
    async (_, init) => {
      assert.equal(
        new Headers(init?.headers).get("Idempotency-Key"),
        "recoup-" + p.key,
      );
      const draft = b.drafts[0];
      assert.deepEqual(JSON.parse(String(init?.body)), {
        from: draft.sender,
        to: [draft.recipient],
        subject: draft.subject,
        text: draft.first,
      });
      return response({ id: uuid });
    },
    now,
  );
  assert.equal(sent.state, "accepted");
  const log = operations(dir);
  assert.equal(log.length, 1);
  assert.ok(plan({ ...r, step: "second" }, b, src, log, now).blockers.length);
  log[0].at = "2026-11-10T01:00:00Z";
  assert.equal(
    plan({ ...r, step: "second" }, b, src, log, now).blockers.length,
    0,
  );
  src.input.events.push({
    ...src.input.events[0],
    journey: b.drafts[0].account,
    kind: "reply",
    id: "answered",
  });
  for (const kind of ["reply", "proposal", "held"] as const) {
    src.input.events.at(-1)!.kind = kind;
    assert.ok(
      plan({ ...r, step: "second" }, b, src, log, now).blockers.some((reason) =>
        reason.includes("stops this sequence"),
      ),
    );
  }
});
test("audience exports use verified company fields or destination-specific hashes and block replay", async (t) => {
  const { dir, b, src } = await fixture(t);
  const m = b.lists.matches.find((x) => x.channel === "meta")!;
  const digest = createHash("sha256")
    .update("june@orchard.example")
    .digest("hex");
  assert.deepEqual(m.digests, [digest]);
  for (const audience of ["company-list", "match-meta"]) {
    const r = { ...reason, action: "export", audience };
    approve(
      b,
      audience,
      audience === "company-list" ? b.lists.companyVersion : m.version,
    );
    const p = plan(r, b, src, operations(dir), now);
    dir.save("preview.json", p);
    assert.equal(p.blockers.length, 0);
    assert.equal(p.method, "LOCAL");
    await deliver(dir, b, src, r, p.version, {}, never, now);
    const content = readFileSync(dir.file(p.file), "utf8");
    assert.ok(
      content.includes(audience === "company-list" ? "companywebsite" : digest),
    );
    assert.doesNotMatch(content, /@|Moor Fund/);
    await assert.rejects(
      deliver(dir, b, src, r, p.version, {}, never, now),
      /approval/,
    );
  }
  assert.ok(
    plan(
      { ...reason, action: "export", audience: "match-google" },
      b,
      src,
      [],
      now,
    ).blockers.length,
  );
});
test("task and list handoff use exact workspace identity, owner and typed CRM records", async (t) => {
  const { dir, b, src } = await fixture(t);
  const r = {
    ...reason,
    action: "task",
    workspace: "sales",
    object: "deals",
    record: "deal",
    owner: uuid,
    content: "Review the project scope",
    deadline: "2026-11-22T16:00:00Z",
  };
  const p = plan(r, b, src, [], now);
  assert.deepEqual(p.blockers, []);
  dir.save("preview.json", p);
  const env = { GTM_SALES_WRITE_TOKEN: "example" };
  await assert.rejects(
    deliver(dir, b, src, r, p.version, env, never, now),
    /same call/,
  );
  src.staged.set("team.json", {});
  src.staged.set("sales.json", {});
  await assert.rejects(
    deliver(
      dir,
      b,
      src,
      r,
      p.version,
      env,
      async () =>
        response({ workspace_id: "other", workspace_slug: "demo-team" }),
      now,
    ),
    /workspace/,
  );
  const result = await deliver(
    dir,
    b,
    src,
    r,
    p.version,
    env,
    async (url, init) => {
      if (String(url).endsWith("self"))
        return response({
          workspace_id: "sales",
          workspace_slug: "demo-sales",
        });
      assert.equal(
        JSON.parse(String(init?.body)).data.linked_records[0].target_record_id,
        "deal",
      );
      return response({ data: { id: { task_id: uuid } } });
    },
    now,
  );
  assert.equal(result.state, "accepted");
  const admission = { ...reason, action: "admit", note: "note", owner: uuid };
  assert.ok(plan(admission, b, src, [], now).blockers.length);
  src.reviews = [
    {
      note: "note",
      checked: today,
      disposition: "services",
      market: "funds",
      reason: "Reviewed business scope",
    },
  ];
  const reviewed = await brief(dir, src);
  const add = plan(admission, reviewed, src, [], now);
  assert.equal(add.blockers.length, 0);
  src.snapshots[0].members = [];
  assert.ok(
    plan(admission, reviewed, src, [], now).blockers.some((x) =>
      x.includes("active member"),
    ),
  );
  assert.equal(plan(r, b, src, [], now).blockers.length, 0);
  src.snapshots[0].members = [uuid];
  assert.equal(
    add.destination,
    "https://api.attio.com/v2/lists/agency_leads/entries",
  );
  src.snapshots[0].lists.agency_leads.push({
    id: "existing",
    record: "example",
    object: "people",
    assigned: true,
    created: today,
  });
  assert.ok(
    plan(admission, await brief(dir, src), src, [], now).blockers.length,
  );
});
test("a one-credit lookup never adopts guessed or personal email and never verifies itself", async (t) => {
  const { dir, src } = await fixture(t);
  src.input.contacts[0].email = undefined;
  const b = await brief(dir, src);
  const r = {
    ...reason,
    action: "enrich",
    account: b.drafts[0].account,
    name: "June Grove",
    limit: 1,
  };
  const p = plan(r, b, src, [], now);
  assert.equal(p.blockers.length, 0);
  dir.save("preview.json", p);
  assert.throws(() => plan({ ...r, limit: 2 }, b, src, [], now));
  await deliver(
    dir,
    b,
    src,
    r,
    p.version,
    { GTM_GETLEADS_TOKEN: "test" },
    async (url, init) => {
      assert.ok(String(url).endsWith("/enrich/from-person"));
      assert.equal(JSON.parse(String(init?.body)).items.length, 1);
      return response({
        results: [
          {
            success: true,
            data: {
              personal_emails: ["never@private.example"],
              email: "wrong@other.example",
              work_email: "candidate@orchard.example",
            },
          },
        ],
      });
    },
    now,
  );
  const output = readFileSync(dir.file(operations(dir)[0].reference!), "utf8");
  assert.doesNotMatch(output, /never@|wrong@/);
  assert.match(output, /candidate@/);
  assert.equal(dir.has("enriched.json"), false);
});
test("Meta staging remains paused, uses reviewed media and requires explicit constrained placement to start", async (t) => {
  const { b, src } = await fixture(t);
  const concept = b.assets[0];
  const media = {
    id: concept.id,
    version: concept.version,
    sha256: "a".repeat(64),
    poster: "b".repeat(64),
    renderer: "c".repeat(64),
  };
  b.media.push(media);
  concept.reviewVersion = hash([concept.version, media.sha256, media.poster]);
  approve(b, concept.id, concept.reviewVersion);
  const op = {
    ...meta,
    action: "meta-ad",
    concept: concept.id,
    page: "34",
    adset: "45",
  };
  const paused = plan(op, b, src, [], now);
  assert.equal(paused.payload.status, "PAUSED");
  assert.ok(paused.blockers.length);
  const a = {
    ...meta,
    action: "meta-launch" as const,
    ad: "67",
    adset: "45",
    audience: "56",
    currency: "USD" as const,
    maxLifetimeCents: 15000,
    endsAt: "2026-12-03T12:00:00Z",
    targetingHash: "a".repeat(64),
  };
  const account = { account_id: "123", currency: "USD", account_status: 1 };
  const ad = {
    account_id: "123",
    id: "67",
    adset_id: "45",
    status: "PAUSED",
    creative: { id: "89" },
  };
  const audience = {
    id: "56",
    account_id: "123",
    subtype: "CUSTOM",
    operation_status: { code: 200 },
  };
  const set = {
    id: "45",
    account_id: "123",
    targeting: {
      custom_audiences: [{ id: "56" }],
      targeting_automation: { advantage_audience: 0 },
    },
    lifetime_budget: "12000",
    campaign_id: "98",
    end_time: a.endsAt,
    status: "ACTIVE",
  };
  const live = await inspectMeta(a, "test", async (url) =>
    response(
      String(url).includes("act_")
        ? account
        : String(url).includes("/56?")
          ? audience
          : String(url).includes("/45?")
            ? set
            : ad,
    ),
  );
  assert.equal(
    live.targetingHash,
    hash([
      account.account_id,
      account.currency,
      live.set,
      live.ad,
      audience.id,
    ]),
  );
  const m = b.lists.matches[0];
  approve(b, "match-meta", m.version);
  const receipt = {
    key: "0".repeat(64),
    version: "a".repeat(64),
    tag: "ok",
    state: "accepted" as const,
    actor: "Reviewer",
    at: now.toISOString(),
  };
  const p = plan(
    { ...a, targetingHash: live.targetingHash },
    b,
    src,
    [
      {
        ...receipt,
        action: "meta-match",
        target: "123/56",
        content: m.version,
        reference: "56",
        context: { exclusive: "true" },
      },
      {
        ...receipt,
        action: "meta-ad",
        target: "123/transfer",
        content: concept.reviewVersion,
        reference: "67",
        context: { account: "123", adset: "45", creative: "89" },
      },
    ],
    now,
  );
  assert.equal(p.blockers.length, 0);
  assert.doesNotThrow(() => checkPlacement(p, live));
  const pause = { ...meta, action: "meta-pause", ad: a.ad };
  const stop = plan(pause, b, src, [], now);
  assert.throws(() => checkPlacement(stop, live), /currently active/);
  assert.doesNotThrow(() =>
    checkPlacement(stop, { ...live, ad: { ...ad, status: "ACTIVE" } }),
  );
  const successful = {
    ...receipt,
    action: "meta-pause",
    reference: a.ad,
    target: stop.target,
    key: stop.key,
  };
  const again = plan(pause, b, src, [successful], now);
  assert.equal(again.blockers.length, 0);
  assert.notEqual(again.key, stop.key);
  assert.notEqual(again.version, stop.version);
  const unresolved = plan(
    pause,
    b,
    src,
    [{ ...successful, state: "uncertain" }],
    now,
  );
  assert.ok(unresolved.blockers.some((x) => x.includes("Reconcile all prior")));
  const previousLaunch = { ...successful, key: p.key, action: "meta-launch" };
  assert.ok(
    plan(a, b, src, [previousLaunch], now).blockers.some((x) =>
      x.includes("confirmed pause"),
    ),
  );
  const relaunch = plan(a, b, src, [previousLaunch, successful], now);
  assert.notEqual(relaunch.key, p.key);
  assert.equal(relaunch.context.previousTransition, stop.key);
  assert.ok(
    relaunch.blockers.length,
    "A pause does not replace the original ad and upload approvals",
  );
  assert.throws(
    () =>
      checkPlacement(p, { ...live, set: { ...set, lifetime_budget: "18000" } }),
    /budget/,
  );
  assert.throws(
    () =>
      checkPlacement(p, {
        ...live,
        set: {
          ...set,
          targeting: {
            ...set.targeting,
            targeting_automation: { advantage_audience: 1 },
          },
        },
      }),
    /expansion/,
  );
  assert.throws(
    () => checkPlacement(p, { ...live, ad: { ...ad, status: "ACTIVE" } }),
    /Paused ad/,
  );
  assert.throws(
    () =>
      checkPlacement(p, { ...live, account: { ...account, currency: "CAD" } }),
    /currency/,
  );
});
