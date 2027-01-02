import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RunError, ready, run } from "./run.mjs";
import { hash, verifySeed, verifyReport } from "./contract.mjs";
import { Conflict } from "./vault.mjs";
const minute = 60000;
const safeStep = (err) => (err instanceof RunError ? err.message : "storage");
// Installation and reviewed input changes run through the private operator, never via HTTP.
export async function install(vault, snapshot) {
  if (await vault.state()) throw new Conflict();
  return writeSnapshot(vault, snapshot, null);
}
export async function replaceReviewed(
  vault,
  snapshot,
  expected,
  clock = Date.now,
) {
  const prior = await latest(vault);
  if (
    !prior ||
    prior.fallback ||
    prior.state.body.current !== expected ||
    prior.state.body.lease?.until > clock()
  )
    throw new Conflict();
  const { seed } = snapshot;
  const old = await vault.find("inputs", prior.state.body.inputs);
  for (const field of ["scope", "ids", "workspaces"])
    assert.deepEqual(seed[field], old[field]);
  assert(Date.parse(seed.checked) > Date.parse(prior.report.status.generated));
  assert(
    Date.parse(seed.checked) <= clock() &&
      verifySeed(seed) >= new Date(clock()).toISOString().slice(0, 10),
  );
  return writeSnapshot(vault, snapshot, prior.state);
}
async function writeSnapshot(vault, { seed, assets, report }, prior) {
  const due = verifySeed(seed);
  verifyReport(report);
  assert(
    report.status.mode === "snapshot" &&
      report.status.version === seed.source &&
      report.status.checked === seed.checked &&
      report.status.generated === seed.checked &&
      report.status.reviewBy === due,
  );
  for (const [file, id] of Object.entries(report.assets))
    assert(seed.assets[file] === id);
  for (const [file, id] of Object.entries(seed.assets)) {
    const bytes = assets.get(file);
    assert(bytes && hash(bytes) === id);
    assert.equal(await vault.ensure("asset", bytes), id);
  }
  const inputs = await vault.ensure("inputs", seed);
  const current = await vault.ensure("report", report);
  const body = {
    format: 1,
    current,
    previous: prior?.body.current ?? null,
    inputs,
    lease: null,
    failure: null,
    installed: prior?.body.installed ?? new Date().toISOString(),
    lastAttempt: null,
  };
  const tag = await vault.save(body, prior?.tag ?? null);
  const confirmed = await vault.state();
  assert(confirmed?.tag === tag && confirmed.body.current === current);
  if (
    prior?.body.previous &&
    prior.body.previous !== current &&
    prior.body.previous !== body.previous
  )
    await vault.retire(prior.body.previous).catch(() => {});
  return current;
}
export async function latest(vault) {
  const state = await vault.state();
  if (!state) return null;
  try {
    const report = verifyReport(await vault.find("report", state.body.current));
    return { state, report, fallback: false };
  } catch {
    if (!state.body.previous) throw Error("No readable report");
    const report = verifyReport(
      await vault.find("report", state.body.previous),
    );
    return { state, report, fallback: true };
  }
}
// One owner action. Compare-and-swap the encrypted pointer only after independent readback.
export async function refresh(vault, env, options = {}) {
  const clock = options.clock ?? Date.now;
  const prior = await latest(vault);
  if (!prior) throw new RunError("inputs");
  const { state: current } = prior;
  if (!ready(env)) throw new RunError("access");
  const before = current.body,
    start = clock(),
    started = new Date(start).toISOString();
  if (
    before.lease?.until > start ||
    start - Date.parse(before.lastAttempt) < minute
  )
    throw new Conflict();
  const lease = { id: randomUUID(), until: start + 12 * minute };
  const lock = { ...before, lease, lastAttempt: started };
  const tag = await vault.save(lock, current.tag);
  let reached;
  try {
    const seed = await vault.find("inputs", before.inputs);
    if (before.hiring) seed.files["hiring.json"] = before.hiring;
    const review = verifySeed(seed);
    if (started.slice(0, 10) > review) throw new RunError("agreements");
    const compute = options.compute ?? run;
    const r = await compute({
      seed,
      asset: (file, id) => vault.find("asset", id),
      mode: "live",
      env,
    });
    const report = verifyReport(r.report);
    assert(
      report.status.mode === "live" &&
        report.status.asOf === started.slice(0, 10),
    );
    assert(
      report.status.reviewBy === review &&
        report.status.checked === seed.checked &&
        Date.parse(report.status.generated) >= start,
    );
    assert(JSON.parse(r.hiring).asOf === report.status.asOf);
    for (const [file, id] of Object.entries(report.assets))
      assert(seed.assets[file] === id);
    if (clock() >= lease.until) throw new RunError("timeout");
    const id = await vault.ensure("report", report);
    const checked = verifyReport(await vault.find("report", id));
    assert.equal(checked.status.version, report.status.version);
    if (
      clock() >= lease.until ||
      new Date(clock()).toISOString().slice(0, 10) !== report.status.asOf
    )
      throw new RunError("timeout");
    // Preserve the last readable report if the newest object had already become unreadable.
    const previous = prior.fallback ? before.previous : before.current;
    const updated = {
      ...lock,
      current: id,
      previous,
      hiring: r.hiring,
      lease: null,
      failure: null,
    };
    const published = await vault.save(updated, tag);
    reached = id;
    const check = await vault.state();
    if (check?.tag !== published || check.body.current !== id)
      throw new Conflict();
    if (
      !prior.fallback &&
      before.previous &&
      before.previous !== before.current &&
      before.previous !== id
    ) {
      // GC cannot affect successful publication. Only the retired, immutable object is eligible.
      await vault.retire(before.previous).catch(() => {});
    }
    return checked.status;
  } catch (err) {
    if (!reached) {
      // A lease lost to another worker also fails this conditional write.
      await vault
        .save(
          {
            ...lock,
            lease: null,
            failure: { step: safeStep(err), at: started },
          },
          tag,
        )
        .catch(() => {});
    }
    if (err instanceof Conflict) throw err;
    throw new RunError(safeStep(err));
  }
}
