import { z } from "zod";
import { validate } from "./normalize.ts";
import type { Store } from "./storage.ts";
import { advertisingRequests } from "./schemas/advertising.ts";
import { companyRequests, name } from "./schemas/requests.ts";
export const requestSchema = z.discriminatedUnion("action", [
  ...companyRequests,
  ...advertisingRequests,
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
