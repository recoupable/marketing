import { z } from "zod";
const id = z.coerce.number().int().positive();
export const account = z.object({
  id,
  domain: z.string(),
  name: z.string().nullish(),
  country: z.string().nullish(),
  status: z.string().nullish(),
});
export const detail = account.extend({
  signals: z.array(
    z.object({
      type: z.string(),
      point: z.string(),
      url: z.string().nullish(),
      occurred_at: z.union([z.iso.date(), z.iso.datetime({ offset: true })]),
    }),
  ),
  contacts: z.array(
    z.object({
      name: z.string().nullish(),
      title: z.string().nullish(),
      email: z.string().nullish(),
      email_status: z.string().nullish(),
      linkedin: z.string().nullish(),
    }),
  ),
});
