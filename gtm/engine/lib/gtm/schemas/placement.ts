import { z } from "zod";
export const id = z.string().regex(/^\d+$/);
const common = z.object({ id, account_id: id });
const targeting = z.looseObject({
  custom_audiences: z.array(z.looseObject({ id })).optional(),
  targeting_automation: z
    .looseObject({ advantage_audience: z.number() })
    .optional(),
});
export const set = common.extend({
  targeting,
  end_time: z.string().optional(),
  lifetime_budget: id.optional(),
  daily_budget: id.optional(),
  campaign_id: id,
  status: z.string(),
});
export const audience = common.extend({
  subtype: z.string(),
  operation_status: z.object({ code: z.number() }).optional(),
});
export const ad = common.extend({
  adset_id: id,
  creative: z.object({ id }),
  status: z.string(),
});
