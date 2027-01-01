import { z } from "zod";
import { validate } from "./normalize.ts";
import { performanceSchema, type Performance } from "./schema.ts";

const digits = z.string().regex(/^\d+$/);
const tracking = z.strictObject({
  id: digits,
  creative: z.string().min(1),
  campaign: z.string().min(1),
  account: digits,
  from: z.iso.date(),
  to: z.iso.date(),
});
const config = z.strictObject({
  version: z.string().regex(/^v[1-9]\d\.0$/),
  ads: z.array(tracking).min(1).max(250),
});
const row = z.object({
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

export async function readInsights(
  raw: unknown,
  token: string,
  asOf: string,
  fetcher: typeof fetch = fetch,
) {
  const spec = validate(config, raw, "Insights mapping");
  if (!token) throw Error("A read token is required for Meta");
  const out: Performance[] = [];
  for (const ad of spec.ads) {
    if (
      ad.from > ad.to ||
      ad.to >= asOf ||
      spec.ads.some(
        (a) => a !== ad && a.id === ad.id && a.from <= ad.to && ad.from <= a.to,
      )
    )
      throw Error("Use closed, non-overlapping reporting periods");
    const params = new URLSearchParams({
      fields:
        "ad_id,account_id,account_currency,spend,reach,impressions,inline_link_clicks",
      time_range: JSON.stringify({ since: ad.from, until: ad.to }),
      level: "ad",
    });
    const r = await fetcher(
      "https://graph.facebook.com/" +
        spec.version +
        "/" +
        ad.id +
        "/insights?" +
        params,
      {
        headers: { Authorization: "Bearer " + token },
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      },
    );
    if (!r.ok) throw Error("Meta insights read failed (" + r.status + ")");
    const res = validate(
      z.object({
        data: z.array(row).length(1),
        paging: z.object({ next: z.string().optional() }).optional(),
      }),
      await r.json(),
      "Ad totals",
    );
    const x = res.data[0];
    if (
      res.paging?.next ||
      x.ad_id !== ad.id ||
      x.account_id !== ad.account ||
      x.date_start !== ad.from ||
      x.date_stop !== ad.to ||
      !["USD", "CAD", "GBP", "EUR", "AUD"].includes(x.account_currency)
    )
      throw Error("Check ad identity, reporting coverage or currency");
    const [major, minor = ""] = x.spend.split(".");
    out.push(
      validate(
        performanceSchema,
        {
          channel: "meta",
          campaign: ad.campaign,
          creative: ad.creative,
          from: ad.from,
          to: ad.to,
          currency: x.account_currency,
          impressions: Number(x.impressions),
          reach: Number(x.reach) || undefined,
          spend: Number(major) * 100 + Number(minor.padEnd(2, "0")),
          clicks:
            x.inline_link_clicks === undefined
              ? null
              : Number(x.inline_link_clicks),
          leads: null,
          complete: false,
          source:
            "Meta Insights · ad " +
            ad.id +
            " · account timezone · inline link clicks",
        },
        "Ad performance",
      ),
    );
  }
  return out;
}
