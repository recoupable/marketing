import { readFileSync } from "node:fs";
import { z } from "zod";
import { readCrmImportExclusions } from "../readCrmImportExclusions.ts";
import { press, pressSchema } from "./press.ts";
import { applyEvidence, checkEvidence } from "./evidence.ts";
import { website } from "./website.ts";
import { readPosts, postsSchema } from "./posts.ts";
import { operations } from "./operations.ts";
import { readInsights } from "./insights.ts";
import { readStripe } from "./stripe.ts";
import { readAttio } from "./attio.ts";
import { checkSnapshot } from "./snapshots.ts";
import { readGraphed } from "./graphed.ts";
import { watchlist } from "./watchlist.ts";
import { research } from "./research.ts";
import {
  accountSchema,
  contactSchema,
  inputSchema,
  signalSchema,
} from "./schema.ts";
import { fresh, rows, validate } from "./normalize.ts";
import type { Store } from "./storage.ts";

const hiringSchema = z.object({
  asOf: z.iso.date(),
  signals: z.array(signalSchema),
  added: z.number(),
  removed: z.number(),
  boards: z.number(),
});
const tamSchema = z.object({
  asOf: z.iso.date(),
  accounts: z.array(accountSchema),
  signals: z.array(signalSchema),
  contacts: z.array(contactSchema),
  unusable: z.number(),
});
export type Refresh = {
  attio?: boolean;
  web?: boolean;
  evidence?: boolean;
  graphed?: boolean;
  jobs?: boolean;
  posts?: boolean;
  insights?: boolean;
  press?: boolean;
  payments?: boolean;
};
export type Env = Record<string, string | undefined>;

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
  const snapshots = [];
  for (const kind of ["team", "sales"] as const) {
    const file = kind + ".json",
      prefix = "GTM_" + kind.toUpperCase() + "_";
    if (flags.attio) {
      const snapshot = await readAttio(
        need(prefix + "WORKSPACE"),
        need(prefix + "TOKEN"),
        kind,
      );
      staged.set(file, { at: now.toISOString(), snapshot });
    }
    if (get(file) !== undefined)
      snapshots.push(
        checkSnapshot(
          get(file),
          kind,
          demo ? undefined : env[prefix + "WORKSPACE"],
        ),
      );
  }
  if (
    snapshots.length === 2 &&
    (snapshots[0].snapshot.workspaceId === snapshots[1].snapshot.workspaceId ||
      snapshots[0].snapshot.workspace === snapshots[1].snapshot.workspace)
  )
    throw Error("Expected distinct CRM workspaces");
  const registry = demo
    ? dir.file("exclusions.json")
    : env.CRM_IMPORT_EXCLUSIONS_FILE || dir.file("exclusions.json");
  const hasRegistry =
    !!(!demo && env.CRM_IMPORT_EXCLUSIONS_FILE) || dir.has("exclusions.json");
  const exclusions = hasRegistry
    ? await readCrmImportExclusions(registry)
    : new Set<string>();
  const crmCurrent =
    hasRegistry &&
    snapshots.length === 2 &&
    snapshots.every(({ snapshot: s, at }) => {
      const age = now.valueOf() - Date.parse(at);
      return (
        demo ||
        (s.workspace === env["GTM_" + s.kind.toUpperCase() + "_WORKSPACE"] &&
          age >= 0 &&
          age < 86400000 &&
          fresh(asOf, at, 1))
      );
    });
  if (flags.graphed)
    staged.set("tam.json", {
      asOf,
      ...(await readGraphed(
        need("GTM_TAM_ORIGIN"),
        need("GTM_TAM_WORKSPACE"),
        need("GTM_TAM_TOKEN"),
        asOf,
      )),
    });
  const tam =
    get("tam.json") !== undefined
      ? validate(tamSchema, get("tam.json"), "TAM cache")
      : undefined;
  if (tam) {
    input.accounts.push(...tam.accounts);
    input.contacts.push(...tam.contacts);
    input.signals.push(...tam.signals);
  }
  if (flags.web)
    staged.set(
      "web.json",
      await website(
        need("GTM_VERCEL_PROJECT_ID"),
        need("GTM_VERCEL_TEAM_ID"),
        asOf,
      ),
    );
  if (flags.posts)
    staged.set(
      "posts.json",
      await readPosts(
        operations(dir),
        asOf,
        need("GTM_POSTBRIDGE_COMPANY_ID"),
        need("GTM_POSTBRIDGE_READ_TOKEN"),
      ),
    );
  const posts = validate(
    postsSchema.optional(),
    get("posts.json"),
    "LinkedIn post receipts",
  );
  if (flags.insights)
    staged.set(
      "insights.json",
      await readInsights(
        dir.get("ads.json"),
        need("GTM_META_READ_TOKEN"),
        asOf,
      ),
    );
  if (flags.payments)
    staged.set(
      "payments.json",
      await readStripe(
        dir.get("charges.json"),
        need("GTM_STRIPE_READ_TOKEN"),
        true,
      ),
    );
  const previous = dir.has("hiring.json")
    ? validate(hiringSchema, dir.get("hiring.json"), "Hiring cache")
    : undefined;
  if (flags.jobs)
    staged.set(
      "hiring.json",
      await watchlist(dir.get("watchlist.json"), asOf, previous?.signals),
    );
  const jobs = validate(hiringSchema.optional(), get("hiring.json"), "Hiring");
  if (jobs)
    input.signals.push(
      ...jobs.signals.map((s) => ({
        ...s,
        verified: s.verified && fresh(asOf, jobs.asOf, 7),
      })),
    );
  if (dir.has("enriched.json"))
    input.contacts.push(
      ...validate(
        z.array(contactSchema),
        dir.get("enriched.json"),
        "Reviewed work addresses",
      ),
    );
  const data = research(
    input.includeResearch,
    dir.has("relationships.csv")
      ? readFileSync(dir.file("relationships.csv"), "utf8")
      : undefined,
  );
  if (flags.evidence) {
    if (!input.includeResearch)
      throw Error("Enable the public music ledger to recheck company evidence");
    staged.set(
      "evidence.json",
      await checkEvidence(research(true).accounts, asOf),
    );
  }
  const evidence = applyEvidence(
    data.accounts,
    get("evidence.json") ?? [],
    asOf,
  );
  if (flags.press)
    staged.set(
      "press.json",
      await press(
        dir.get("press-config.json"),
        [...data.accounts, ...input.accounts],
        asOf,
      ),
    );
  const news = validate(
    pressSchema.optional(),
    get("press.json"),
    "Press snapshot",
  );
  const portfolio = dir.has("portfolio.csv")
    ? rows(readFileSync(dir.file("portfolio.csv"), "utf8"), [
        "id",
        "name",
        "lifecycle",
        "owner",
        "primary_outcome",
        "next_action",
        "next_review",
      ]).map((r) => ({
        id: r.id,
        name: r.name,
        state: r.lifecycle,
        owner: r.owner,
        measure: r.primary_outcome,
        next: r.next_action,
        review: r.next_review,
        verified: r.verification,
        rank: Number(r.rank) || 0,
      }))
    : [];
  if (new Set(portfolio.map((x) => x.id)).size !== portfolio.length)
    throw Error("Duplicate funnel ID");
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
