import { z } from "zod";
import { validate } from "./normalize.ts";

const text = z.string(),
  optional = text.optional(),
  date = z.iso.date(),
  flag = z.boolean();
const uid = text.regex(/^[a-z0-9_-]+$/i);
const listEntry = z.object({
  id: uid,
  record: uid,
  object: uid,
  stage: optional,
  assigned: flag,
  type: optional,
  created: date,
});
const snapshot = z.object({
  workspace: text.regex(/^[a-z0-9-]+$/),
  workspaceId: uid,
  kind: z.enum(["team", "sales"]),
  lists: z.record(uid, z.array(listEntry)),
  personalExclusions: z.array(text),
  people: z.array(
    z.object({
      id: uid,
      name: optional,
      title: optional,
      company: optional,
      emails: z.array(text),
      last: optional,
      relation: optional,
      stage: optional,
      profile: optional,
      review: optional,
      persona: optional,
      unsubscribed: flag,
    }),
  ),
  companies: z.array(
    z.object({
      id: uid,
      name: optional,
      domains: z.array(text),
      kind: optional,
      stage: optional,
      fit: optional,
      capacity: optional,
      group: optional,
      next: optional,
      due: optional,
      reviewed: optional,
      owner: flag,
      last: optional,
      review: optional,
      country: optional,
    }),
  ),
  tasks: z.array(
    z.object({
      id: uid,
      linked: z.array(uid),
      done: flag,
      due: date.optional(),
    }),
  ),
  deals: z.array(
    z.object({
      id: uid,
      name: optional,
      stage: optional,
      company: optional,
      people: z.array(uid),
      amount: z.number().nullable(),
      currency: optional,
      assigned: flag,
      created: date,
    }),
  ),
  website: z.array(
    z.object({
      id: uid,
      person: uid,
      at: text,
      type: z.enum(["inquiry", "signup", "roi", "audit"]),
      submission: optional,
      first: optional,
      latest: optional,
      campaign: optional,
      path: optional,
    }),
  ),
  totals: z.object({
    companies: z.number().int(),
    people: z.number().int(),
    deals: z.number().int(),
    lists: z.record(text, z.number().int()),
  }),
});
export type Crm = z.output<typeof snapshot>;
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
