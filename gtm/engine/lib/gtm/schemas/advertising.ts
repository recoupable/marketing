import { z } from "zod";
import { scope, id } from "./requests.ts";
const digits = z.string().regex(/^[1-9][0-9]{0,39}$/);
const version = z.string().regex(/^v[1-9]\d\.0$/);
const graph = { account: digits, version };
const media = { ...graph, concept: id };
export const advertisingRequests = [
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
] as const;
