import { offerCodes } from "./offers.ts";
import { z } from "zod";

const text = z.string().trim().min(1).max(3000);
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/);
const date = z.iso.date();
const source = z
  .string()
  .url()
  .max(2000)
  .refine((x) => {
    if (!URL.canParse(x)) return false;
    const u = new URL(x);
    return (
      ["https:", "http:"].includes(u.protocol) && !u.username && !u.password
    );
  });
const host = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
  );
export const segmentSchema = z.enum([
  "rightsholders",
  "funds",
  "operators",
  "institutional",
  "executives",
  "partners",
  "research",
]);
export const accountSchema = z.strictObject({
  domain: host,
  name: text,
  segment: segmentSchema,
  source,
  fact: text,
  checked: date,
  priority: z.boolean().default(false),
  status: z.enum(["verified", "research", "hold"]).default("research"),
  country: text.optional(),
  group: text.optional(),
  context: text.optional(),
  capacity: z.enum(["lean", "substantial", "unknown"]).default("unknown"),
  warmPath: text.optional(),
});
export const signalKinds = [
  "inquiry",
  "reply",
  "mandate",
  "acquisition",
  "funding",
  "hiring",
  "growth",
  "technology",
  "executive",
  "news",
  "engagement",
  "visitor",
] as const;
export const signalSchema = z.strictObject({
  domain: host,
  kind: z.enum(signalKinds),
  at: date,
  source,
  fact: text,
  verified: z.boolean().default(false),
  eventId: id.optional(),
});
export const contactSchema = z.strictObject({
  domain: host,
  name: text,
  title: text,
  source,
  checked: date,
  profile: source.optional(),
  roleVerified: z.boolean().default(false),
  email: z
    .email()
    .transform((s) => s.toLowerCase())
    .optional(),
  verifiedOn: date.optional(),
  provider: z
    .enum(["first-party", "crm", "public", "graphed", "getleads", "other"])
    .default("public"),
  role: z.enum(["buyer", "champion", "referral", "unknown"]).default("unknown"),
  blocked: z.boolean().default(false),
});
// Purpose and destination are independent. Never derive a grant from an enriched address or a newsletter opt-in.
export const grantSchema = z.strictObject({
  email: z.email().transform((x) => x.toLowerCase()),
  domain: host,
  channel: z.enum(["email", "meta", "google", "linkedin"]),
  evidence: text,
  firstParty: z.literal(true),
  confirmed: date,
  expires: date,
  workEmailVerified: date,
  status: z.enum(["permitted", "withdrawn"]),
});
const money = z.number().int().nonnegative().safe();
const currency = z.string().regex(/^[A-Z]{3}$/);
const funnel = z.string().regex(/^F\d{2,3}$/);
const platform = z.enum(["meta", "google", "linkedin", "email", "organic"]);
export const performanceSchema = z
  .strictObject({
    channel: platform,
    creative: id,
    campaign: id,
    from: date,
    to: date,
    currency,
    spend: money,
    impressions: money,
    clicks: money.nullable(),
    reach: money.positive().optional(),
    leads: money.nullable(),
    complete: z.boolean().default(false),
    source: text,
    audienceSize: money.positive().optional(),
    matched: money.optional(),
  })
  .refine(
    (r) =>
      r.to >= r.from &&
      (r.matched === undefined ||
        (r.audienceSize !== undefined && r.matched <= r.audienceSize)),
  );
export const eventSchema = z
  .strictObject({
    id,
    at: z.iso.datetime({ offset: true }),
    kind: z.enum([
      "visit",
      "inquiry",
      "reply",
      "meeting",
      "held",
      "qualified",
      "opportunity",
      "proposal",
      "won",
      "lost",
      "payment",
      "refund",
    ]),
    journey: id,
    source: text,
    test: z.boolean().default(false),
    funnel: funnel.optional(),
    channel: platform.optional(),
    campaign: id.optional(),
    creative: id.optional(),
    basis: z.enum(["tracked", "buyer", "unknown"]).default("unknown"),
    deal: id.optional(),
    amount: money.optional(),
    currency: currency.optional(),
    payment: id.optional(),
    product: z.enum(["services", "software", "api"]).optional(),
    evidence: z
      .strictObject({
        role: text,
        problem: text,
        service: text,
        nextStep: text,
      })
      .optional(),
  })
  .refine((e) => e.kind !== "qualified" || !!e.evidence)
  .refine(
    (e) =>
      !["opportunity", "proposal", "won", "lost", "payment", "refund"].includes(
        e.kind,
      ) || !!e.deal,
  )
  .refine(
    (e) =>
      !["payment", "refund"].includes(e.kind) ||
      (e.amount !== undefined && !!e.currency && !!e.payment && !!e.product),
  )
  .refine(
    (e) =>
      e.basis === "unknown" ||
      !!(e.funnel && e.channel && e.campaign && e.creative),
  );
export const inputSchema = z.strictObject({
  accounts: z.array(accountSchema).default([]),
  contacts: z.array(contactSchema).default([]),
  signals: z.array(signalSchema).default([]),
  events: z.array(eventSchema).default([]),
  performance: z.array(performanceSchema).default([]),
  permissions: z.array(grantSchema).default([]),
  blockedDomains: z.array(host).default([]),
  blockedEmails: z
    .array(z.email().transform((x) => x.toLowerCase()))
    .default([]),
  // Campaign and sender identities must come from the operator, not an inferred mailbox.
  sender: z
    .strictObject({
      name: text,
      email: z.email(),
      unsubscribe: source.refine((s) => s.startsWith("https://")),
      postal: text,
    })
    .optional(),
  weights: z
    .partialRecord(z.enum(signalKinds), z.number().int().min(0).max(60))
    .default({}),
  priority: z.literal("music").default("music"),
  goal: z
    .strictObject({
      currency,
      by: date,
      mrr: z
        .number()
        .int()
        .positive()
        .max(Math.floor(Number.MAX_SAFE_INTEGER / 12)),
    })
    .optional(),
  includeResearch: z.boolean().default(true),
  edits: z
    .array(
      z.strictObject({
        domain: host,
        person: text,
        source,
        at: date,
        offer: z.enum(offerCodes).optional(),
        subject: text.max(160).refine((s) => !/[\r\n]/.test(s)),
        first: text,
        second: text,
        call: text,
      }),
    )
    .default([]),
  ownerReviews: z
    .array(
      z.strictObject({
        domain: host,
        version: z.string().regex(/^[a-f0-9]{64}$/),
        checked: date,
        reviewer: text,
        source: text,
        state: z.enum(["clear", "hold"]),
      }),
    )
    .default([]),
  suppressionsChecked: date.optional(),
});
export type Input = z.output<typeof inputSchema>;
export type Account = z.output<typeof accountSchema>;
export type Contact = z.output<typeof contactSchema>;
export type Signal = z.output<typeof signalSchema>;
export type Event = z.output<typeof eventSchema>;
export type Performance = z.output<typeof performanceSchema>;
export type Grant = z.output<typeof grantSchema>;
