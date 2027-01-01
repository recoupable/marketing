import { z } from "zod";
import { validate } from "./normalize.ts";
import type { Store } from "./storage.ts";

const name = z.string().trim().min(1).max(200);
const digits = z.string().regex(/^[1-9][0-9]{0,39}$/);
const id = z.string().regex(/^[\w-]{1,150}$/);
const version = z.string().regex(/^v[1-9]\d\.0$/);
const graph = { account: digits, version };
const media = { ...graph, concept: id };
const reason = z.string().trim().min(5).max(500);
const scope = { actor: name, reason };
export const requestSchema = z.discriminatedUnion("action", [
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
  z.strictObject({
    action: z.literal("meta-match"),
    ...scope,
    ...graph,
    audience: digits,
    termsConfirmed: z.literal(true),
    emptyDedicatedAudience: z.literal(true),
  }),
  z.strictObject({ action: z.literal("meta-video"), ...scope, ...media }),
  z.strictObject({ action: z.literal("meta-poster"), ...scope, ...media }),
  z.strictObject({
    action: z.literal("meta-creative"),
    ...scope,
    ...media,
    page: digits,
  }),
  z.strictObject({
    action: z.literal("meta-ad"),
    ...scope,
    ...media,
    page: digits,
    adset: digits,
  }),
  z.strictObject({
    action: z.literal("meta-pause"),
    ...scope,
    ...graph,
    ad: digits,
  }),
  z.strictObject({
    action: z.literal("meta-launch"),
    ...scope,
    ...graph,
    ad: digits,
    adset: digits,
    audience: digits,
    currency: z.enum(["USD", "CAD", "EUR", "GBP", "AUD"]),
    maxLifetimeCents: z.number().int().positive().safe(),
    endsAt: z.iso.datetime({ offset: true }),
    targetingHash: z.string().regex(/^[a-f0-9]{64}$/),
  }),
]);
export type Request = z.output<typeof requestSchema>;
const receipt = z.strictObject({
  key: z.string().regex(/^[a-f0-9]{64}$/),
  version: z.string().regex(/^[a-f0-9]{64}$/),
  at: z.iso.datetime(),
  action: z.string(),
  state: z.enum(["started", "accepted", "uncertain", "confirmed_no_effect"]),
  reference: z.string().max(200).optional(),
  actor: name,
  tag: z.string(),
  target: z.string(),
  content: z.string().optional(),
  context: z.record(z.string(), z.string()).optional(),
});
export type Receipt = z.output<typeof receipt>;
export function operations(dir: Store) {
  return validate(
    z.array(receipt),
    dir.has("operations.json") ? dir.get("operations.json") : [],
    "Operation ledger",
  );
}
