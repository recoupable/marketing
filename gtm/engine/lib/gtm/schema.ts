import { offerCodes } from "./offers.ts";
import { z } from "zod";

import { host, text, date, source, currency } from "./schemas/common.ts";
import {
  accountSchema,
  contactSchema,
  signalKinds,
  signalSchema,
  grantSchema,
} from "./schemas/accounts.ts";
import { performanceSchema, eventSchema } from "./schemas/results.ts";
export * from "./schemas/accounts.ts";
export * from "./schemas/results.ts";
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
