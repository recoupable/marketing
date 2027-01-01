import { z } from "zod";
import { validate } from "./normalize.ts";
import { snapshot, type Crm } from "./schemas/snapshot.ts";
export type { Crm };
const required = {
  team: [
    "agency_leads",
    "valuation_leads",
    "customer_success",
    "recoup_weekly_account_queue",
  ],
  sales: ["target_accounts", "warm_leads", "customers", "active_accounts"],
};

export function checkSnapshot(
  raw: unknown,
  kind: "team" | "sales",
  workspace?: string,
): { at: string; snapshot: Crm } {
  const result = validate(
    z.object({ at: z.iso.datetime(), snapshot }),
    raw,
    kind + " CRM snapshot",
  );
  const s = result.snapshot;
  if (kind !== s.kind || (workspace && workspace !== s.workspace))
    throw Error("CRM workspace mismatch");
  if (
    required[kind].some(
      (k) => s.lists[k]?.length !== s.totals.lists[k] || !s.lists[k],
    ) ||
    s.companies.length !== s.totals.companies ||
    s.deals.length !== s.totals.deals ||
    s.people.length > s.totals.people ||
    (kind === "team" && s.people.length !== s.totals.people) ||
    [
      s.companies,
      s.people,
      s.deals,
      s.tasks,
      s.website,
      ...Object.values(s.lists),
    ].some((r) => new Set(r.map((x) => x.id)).size !== r.length)
  ) {
    throw Error("Incomplete or repeated CRM data. Refresh both sources.");
  }
  return result;
}
