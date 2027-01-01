import { z } from "zod";
import { formPath, failureKind, failureReason } from "./analyticsLabels.ts";
export const review = z.strictObject({
  note: z.string().min(1),
  market: z.enum(["rightsholders", "funds"]).optional(),
  disposition: z.enum([
    "vendor",
    "likely_spam",
    "test",
    "creator",
    "check_scope",
    "services",
    "build",
    "setup",
    "prior_relationship",
  ]),
  reason: z.string().min(2).max(500),
  checked: z.iso.date(),
  reply: z.string().max(1500).optional(),
});
export const websiteSchema = z.object({
  query: z.object({ since: z.iso.datetime(), until: z.iso.datetime() }),
  data: z.array(
    z.object({
      eventName: z.string(),
      visitors: z.number().int().nonnegative(),
      count: z.number().int().nonnegative(),
    }),
  ),
  receipts: z.array(
    z.object({
      id: z.string().regex(/^[a-f0-9]{64}$/),
      path: formPath,
      count: z.number().int().positive(),
    }),
  ),
  channel: z
    .array(
      z.object({
        eventName: z.string(),
        utmCampaign: z.string().nullish(),
        count: z.number().int().nonnegative(),
      }),
    )
    .optional(),
  forms: z
    .array(
      z.object({
        path: formPath.or(z.literal("Unknown")),
        eventName: z.string(),
        count: z.number().int().nonnegative(),
        visitors: z.number().int().nonnegative(),
      }),
    )
    .optional(),
  failures: z
    .array(
      z
        .object({
          "eventData/reason": failureReason,
          detail: failureKind.optional(),
          count: z.number().int().nonnegative(),
          visitors: z.number().int().nonnegative().optional(),
        })
        .refine((r) => !r.detail || r["eventData/reason"] === "rejected"),
    )
    .optional(),
  byDay: z
    .array(
      z.object({
        timestamp: z.iso.datetime(),
        eventName: z.string(),
        count: z.number().int().nonnegative(),
      }),
    )
    .optional(),
});

export type WebMetrics = z.output<typeof websiteSchema>;
