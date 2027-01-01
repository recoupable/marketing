import { z } from "zod";

const digits = z.string().regex(/^\d+$/);
const tracking = z.strictObject({
  id: digits,
  creative: z.string().min(1),
  campaign: z.string().min(1),
  account: digits,
  from: z.iso.date(),
  to: z.iso.date(),
});
export const config = z.strictObject({
  version: z.string().regex(/^v[1-9]\d\.0$/),
  ads: z.array(tracking).min(1).max(250),
});
export const row = z.object({
  ad_id: digits,
  account_id: digits,
  date_start: z.iso.date(),
  date_stop: z.iso.date(),
  account_currency: z.string(),
  impressions: digits,
  reach: digits.optional(),
  spend: z.string().regex(/^\d+(?:\.\d{1,2})?$/),
  inline_link_clicks: digits.optional(),
});
