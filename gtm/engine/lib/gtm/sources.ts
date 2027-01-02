import { inputSchema } from "./schema.ts";
import { validate, fresh } from "./normalize.ts";
import { readCrm } from "./sources/crm.ts";
import { readMarketing } from "./sources/marketing.ts";
import { collectSignals } from "./sources/research.ts";
import { collectResearch } from "./sources/ledger.ts";
import type { Env, Refresh } from "./sources/context.ts";
export type { Env, Refresh };
import type { Store } from "./storage.ts";
export async function sources(
  dir: Store,
  asOf: string,
  flags: Refresh,
  env: Env,
  now: Date = new Date(),
) {
  const input = validate(inputSchema, dir.get("input.json"), "Input");
  const demo = dir.has("demo.json");
  if (
    (demo || now.toISOString().slice(0, 10) !== asOf) &&
    Object.values(flags).some(Boolean)
  )
    throw Error(
      "Remote refresh requires a non-demo directory and today's UTC date",
    );
  const staged = new Map<string, unknown>();
  const get = (name: string) =>
    staged.has(name)
      ? staged.get(name)
      : dir.has(name)
        ? dir.get(name)
        : undefined;
  const need = (name: string) => {
    const value = env[name];
    if (!value) throw Error("Missing " + name);
    return value;
  };

  const context = {
    dir,
    asOf,
    flags,
    env,
    now,
    input,
    staged,
    get,
    need,
    demo,
  };
  const { snapshots, crmCurrent, hasRegistry, exclusions } =
    await readCrm(context);
  const { jobs, tam } = await collectSignals(context);
  const posts = await readMarketing(context);
  const { data, news, portfolio, evidence } = await collectResearch(context);
  const health = {
    asOf,
    demo,
    evidence,
    crmCurrent,
    registry: hasRegistry,
    exclusions: exclusions.size,
    attio: snapshots.map((x) => ({
      kind: x.snapshot.kind,
      workspace: x.snapshot.workspace,
      at: x.at,
    })),
    jobs: jobs && {
      asOf: jobs.asOf,
      boards: jobs.boards,
      count: jobs.signals.length,
      added: jobs.added,
      removed: jobs.removed,
      current: fresh(asOf, jobs.asOf, 7),
    },
    tam: tam && {
      asOf: tam.asOf,
      records: tam.accounts.length,
      unusable: tam.unusable,
    },
    permissions: fresh(asOf, input.suppressionsChecked, 1),
    sender: !!input.sender,
  };
  return {
    input,
    health,
    data,
    news,
    posts,
    portfolio,
    snapshots: snapshots.map((x) => x.snapshot),
    exclusions,
    staged,
    reviews: get("reviews.json") ?? [],
    web: get("web.json"),
  };
}
export type Sources = Awaited<ReturnType<typeof sources>>;
