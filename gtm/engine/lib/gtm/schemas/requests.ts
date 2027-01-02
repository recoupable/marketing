import { z } from "zod";
export const name = z.string().trim().min(1).max(200);
export const id = z.string().regex(/^[\w-]{1,150}$/);
const reason = z.string().trim().min(5).max(500);
export const scope = { actor: name, reason };
export const companyRequests = [
  z.strictObject({
    action: z.literal("post"),
    ...scope,
    account: z.number().int().positive().safe(),
    username: name,
    concept: id,
    mode: z.enum(["draft", "publish"]),
  }),
  z.strictObject({
    action: z.literal("task"),
    ...scope,
    workspace: z.enum(["team", "sales"]),
    object: z.enum(["people", "deals"]),
    record: id,
    owner: z.uuid(),
    deadline: z.iso.datetime({ offset: true }),
    content: z.string().trim().min(3).max(1000),
  }),
  z.strictObject({
    action: z.literal("admit"),
    ...scope,
    note: id,
    owner: z.uuid(),
  }),
  z.strictObject({
    action: z.literal("enrich"),
    ...scope,
    account: id,
    name,
    limit: z.literal(1),
  }),
  z.strictObject({
    action: z.literal("email"),
    ...scope,
    draft: id,
    step: z.enum(["first", "second"]),
    inboxChecked: z.iso.datetime({ offset: true }),
    noReply: z.literal(true),
  }),
  z.strictObject({
    action: z.literal("export"),
    ...scope,
    audience: z.enum([
      "company-list",
      "match-meta",
      "match-google",
      "match-linkedin",
    ]),
  }),
] as const;
