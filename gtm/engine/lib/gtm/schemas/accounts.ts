import { z } from "zod";
import { text, id, date, source, host } from "./common.ts";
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
