import { z } from "zod";
import { id, account } from "../postBridge.ts";
export const result = z.object({
  post_id: id,
  social_account_id: account,
  success: z.boolean(),
  platform_data: z.object({ url: z.string().nullish() }).nullish(),
});
const report = z.object({
  post: id,
  company: account,
  concept: id.optional(),
  state: z.enum([
    "draft",
    "pending",
    "reported success",
    "failed",
    "published",
    "changed",
  ]),
  url: z.string().optional(),
});
export const postsSchema = z.object({
  asOf: z.iso.date(),
  items: z.array(report),
});
