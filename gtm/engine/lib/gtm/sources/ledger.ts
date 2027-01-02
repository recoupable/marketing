import { readFileSync } from "node:fs";
import { press, pressSchema } from "../press.ts";
import { applyEvidence, checkEvidence } from "../evidence.ts";
import { research } from "../research.ts";
import { rows, validate } from "../normalize.ts";
import type { ReadContext } from "./context.ts";
export async function collectResearch({
  flags,
  asOf,
  dir,
  input,
  get,
  staged,
}: ReadContext) {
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
  return { data, evidence, news, portfolio };
}
