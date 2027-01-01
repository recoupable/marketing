import { z } from "zod";
import { text, id, date, money, currency, funnel, platform } from "./common.ts";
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
      (r.reach === undefined || r.reach <= r.impressions) &&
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
