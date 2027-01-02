import test from "node:test";
import assert from "node:assert/strict";
import { vault, Conflict } from "../service/vault.mjs";
import { install, latest, refresh, replaceReviewed } from "../service/desk.mjs";
import { verifySeed, verifyReport } from "../service/contract.mjs";
import { RunError, ready } from "../service/run.mjs";
import { init, compute, env, start, sample } from "./fixture.mjs";
import { secret } from "./store.mjs";

test("strict inventory keeps credentials, old CRM exports and paths out of live seed", () => {
  for (const path of [
    ".env",
    "sales.json",
    "team.json",
    "raw.pdf",
    "../auth",
    "debug.log",
    "operation.lock",
    "reviews.mjs",
  ]) {
    const seed = sample().seed;
    seed.files[path] = "unsafe";
    assert.throws(() => verifySeed(seed));
  }
  const seed = sample().seed;
  delete seed.files["exclusions.json"];
  assert.throws(() => verifySeed(seed));
  const wrong = sample().seed;
  wrong.files["input.json"] = '{"priority":"executives"}';
  assert.throws(() => verifySeed(wrong));
  wrong.files["input.json"] = '{"priority":"music","goal":500}';
  assert.throws(() => verifySeed(wrong));
  const incomplete = sample().report;
  incomplete.files["workbench.html"] = "changed";
  assert.throws(() => verifyReport(incomplete));
});
test("all stored objects encrypted, separate accounts cannot read them and a second install cannot overwrite", async () => {
  const { store, storage, objects } = await init();
  assert(
    ![...objects.values()].some((x) =>
      x.buffer.includes("Private synthetic sample"),
    ),
  );
  const snapshot = sample(),
    current = await store.state();
  for (const [kind, value] of [
    ["state", current.body],
    ["inputs", snapshot.seed],
    ["report", snapshot.report],
    ["asset", snapshot.assets.get("demo.mp4")],
  ]) {
    const bytes = Buffer.isBuffer(value)
      ? value
      : Buffer.from(JSON.stringify(value));
    const name = [...objects.keys()].find(
      (k) => k === kind || k.startsWith(kind + "-"),
    );
    assert(name && !objects.get(name).buffer.includes(bytes));
  }
  await assert.rejects(install(store, sample()), Conflict);
  await assert.rejects(vault(storage, secret()).state());
  const before = objects.get("state");
  objects.set("state", [...objects.values()][0]);
  await assert.rejects(store.state());
  objects.set("state", before);
  before.buffer[20] ^= 1;
  await assert.rejects(store.state());
});
test("a broad Stripe key or duplicate CRM identity is refused before any read", async () => {
  const { store } = await init(),
    before = await store.state();
  assert(!ready({ ...env, GTM_TEAM_TOKEN: env.GTM_SALES_TOKEN }));
  assert(!ready({ ...env, GTM_VERCEL_READ_TOKEN: null }));
  await assert.rejects(
    refresh(
      store,
      { ...env, GTM_STRIPE_READ_TOKEN: ["sk", "live", "broad"].join("_") },
      { clock: () => start },
    ),
    /access/,
  );
  assert.deepEqual(await store.state(), before);
});
test("concurrent requests have a single winner and serve the existing report during work", async () => {
  const { store, id } = await init();
  let release;
  const paused = new Promise((resolve) => (release = resolve));
  let mark;
  const started = new Promise((resolve) => (mark = resolve));
  const first = refresh(store, env, {
    clock: () => start,
    compute: async () => {
      mark();
      await paused;
      return compute()();
    },
  });
  await started;
  assert((await latest(store)).state.body.current === id);
  await assert.rejects(
    refresh(store, env, { clock: () => start, compute: compute() }),
    Conflict,
  );
  release();
  await first;
  const { state, report } = await latest(store);
  assert.equal(state.body.previous, id);
  assert.equal(state.body.lease, null);
  assert.equal(report.status.mode, "live");
  await assert.rejects(
    refresh(store, env, { clock: () => start + 5, compute: compute() }),
    Conflict,
  );
});
test("malformed, timed-out and interrupted refreshes preserve last verified version and suppress error bodies", async () => {
  for (const f of [
    async () => {
      throw new Error("sensitive record");
    },
    async () => {
      throw new RunError("timeout");
    },
    compute(start, { arr: 8 }),
    compute(start, { mode: "snapshot" }),
    compute(start - 86400000),
  ]) {
    const { store, id } = await init();
    await assert.rejects(
      refresh(store, env, { clock: () => start, compute: f }),
      RunError,
    );
    const { state } = await latest(store);
    assert.equal(state.body.current, id);
    assert(!JSON.stringify(state.body).includes("sensitive"));
    assert.equal(state.body.lease, null);
    assert(state.body.failure);
  }
});
test("readback corruption cannot promote unverified results", async () => {
  const { store, objects, id } = await init();
  const target = {
    ...store,
    ensure: async (t, v) => {
      const name = await store.ensure(t, v);
      objects.get(t + "-" + name).buffer[12] ^= 2;
      return name;
    },
  };
  await assert.rejects(
    refresh(target, env, { clock: () => start, compute: compute() }),
    RunError,
  );
  assert.equal((await latest(store)).state.body.current, id);
});
test("an expired worker cannot replace a newer publication", async () => {
  const { store } = await init();
  const later = start + 13 * 60000;
  await assert.rejects(
    refresh(store, env, {
      clock: () => start,
      compute: async () => {
        await refresh(store, env, {
          clock: () => later,
          compute: compute(later),
        });
        return compute()();
      },
    }),
    Conflict,
  );
  const { report, state } = await latest(store);
  assert.equal(report.status.generated, new Date(later).toISOString());
  assert.equal(state.body.failure, null);
});
test("agreement review expiry blocks all new source reads", async () => {
  const { store, id } = await init();
  let calls = 0;
  await assert.rejects(
    refresh(store, env, {
      clock: () => start + 31 * 86400000,
      compute: async () => calls++,
    }),
    /agreements/,
  );
  assert.equal(calls, 0);
  assert.equal((await latest(store)).state.body.current, id);
});
test("previous good version survives an unreadable latest version and retirement only removes older reports", async () => {
  const { store, id, objects } = await init();
  for (const when of [start, start + 61000, start + 122000])
    await refresh(store, env, { clock: () => when, compute: compute(when) });
  const { state } = await latest(store);
  assert(!objects.has("report-" + id));
  assert.equal(
    [...objects.keys()].filter((n) => n.startsWith("report-")).length,
    2,
  );
  objects.get("report-" + state.body.current).buffer[0] ^= 1;
  const previous = await latest(store);
  assert(previous.fallback);
  assert.equal(
    previous.report.status.generated,
    new Date(start + 61000).toISOString(),
  );
});

test("reviewed updates require a newer matching snapshot and keep the last good report", async () => {
  const { store, id } = await init();
  const clock = () => start + 120000;
  const snap = sample();
  assert.equal(await latest(store).then((v) => v.state.body.current), id);
  await assert.rejects(replaceReviewed(store, snap, id, clock));
  const checked = new Date(start + 60000).toISOString();
  snap.seed.checked = checked;
  snap.report.status.generated = checked;
  snap.report.status.checked = checked;
  await assert.rejects(
    replaceReviewed(store, snap, "f".repeat(64), clock),
    Conflict,
  );
  for (const key of ["workspaces", "ids", "scope"]) {
    const wrong = structuredClone(snap);
    const field = key === "scope" ? "project" : "team";
    wrong.seed[key][field] =
      key === "ids"
        ? "cccccccc-cccc-cccc-cccc-cccccccccccc"
        : key === "scope"
          ? "prj_WrongTarget"
          : "unapproved";
    await assert.rejects(replaceReviewed(store, wrong, id, clock));
  }
  const mismatched = structuredClone(snap);
  mismatched.report.status.reviewBy = "2027-02-02";
  await assert.rejects(replaceReviewed(store, mismatched, id, clock));
  const changed = await replaceReviewed(store, snap, id, clock);
  const { state } = await latest(store);
  assert.equal(state.body.previous, id);
  assert.equal(state.body.current, changed);
  assert.equal(
    (await store.find("report", id)).status.generated,
    new Date(start).toISOString(),
  );
  await assert.rejects(replaceReviewed(store, snap, id, clock), Conflict);
});
test("unknown seed metadata, empty targets and forward-dated reviews are rejected", () => {
  for (const seed of [
    { ...sample().seed, token: "private" },
    { ...sample().seed, ids: { ...sample().seed.ids, extra: "unexpected" } },
    {
      ...sample().seed,
      files: {
        ...sample().seed.files,
        "focus.json": '[{"deal":"s1","checked":"2027-02-26"}]',
      },
    },
    {
      ...sample().seed,
      files: {
        ...sample().seed.files,
        "input.json": '{"priority":"music","goal":0}',
      },
    },
  ])
    assert.throws(() => verifySeed(seed));
});
test("a successful refresh preserves the working fallback if the current copy was damaged", async () => {
  const { store, id, objects } = await init();
  await refresh(store, env, { clock: () => start, compute: compute() });
  const old = (await store.state()).body.current;
  objects.get("report-" + old).buffer[1] ^= 1;
  const later = start + 61000;
  await refresh(store, env, { clock: () => later, compute: compute(later) });
  const { state } = await latest(store);
  assert.equal(state.body.previous, id);
  objects.get("report-" + state.body.current).buffer[1] ^= 1;
  assert((await latest(store)).fallback);
});

test("an expired lease cannot publish even if no competing worker arrived", async () => {
  const { store, id } = await init();
  let now = start;
  await assert.rejects(
    refresh(store, env, {
      clock: () => now,
      compute: async () => {
        now += 13 * 60000;
        return compute()();
      },
    }),
    (e) => e instanceof RunError && e.message === "timeout",
  );
  const state = await store.state();
  assert.equal(state.body.current, id);
  assert.equal(state.body.lease, null);
});
test("live reporting must preserve the exact reviewed input timestamp", async () => {
  const { store, id } = await init();
  await assert.rejects(
    refresh(store, env, {
      clock: () => start,
      compute: compute(start, {
        checked: new Date(start - 86400000).toISOString(),
      }),
    }),
  );
  assert.equal((await store.state()).body.current, id);
});
test("the signed USD projection and numeric media count are required", () => {
  const { seed, report } = sample();
  seed.files["agreements.json"] = '[{"deal":"s1","currency":"EUR"}]';
  assert.throws(() => verifySeed(seed), /currency/);
  for (const media of ["malformed", null, -1, 1.5, undefined])
    assert.throws(() =>
      verifyReport({ ...report, status: { ...report.status, media } }),
    );
});
