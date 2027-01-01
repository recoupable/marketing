import { z } from "zod";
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
export const snapshot = z.object({
  workspace: text.regex(/^[a-z0-9-]+$/),
  workspaceId: uid,
  members: z.array(z.uuid()).optional(),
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
