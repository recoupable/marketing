import { z } from "zod";
import { validate, hash } from "./normalize.ts";
import type { Request } from "./operations.ts";

const id = z.string().regex(/^\d+$/);
const common = z.object({ id, account_id: id });
const targeting = z.looseObject({
  custom_audiences: z.array(z.looseObject({ id })).optional(),
  targeting_automation: z
    .looseObject({ advantage_audience: z.number() })
    .optional(),
});
const set = common.extend({
  targeting,
  end_time: z.string().optional(),
  lifetime_budget: id.optional(),
  daily_budget: id.optional(),
  campaign_id: id,
  status: z.string(),
});
const audience = common.extend({
  subtype: z.string(),
  operation_status: z.object({ code: z.number() }).optional(),
});
const ad = common.extend({
  adset_id: id,
  creative: z.object({ id }),
  status: z.string(),
});

export async function inspectMeta(
  req: Extract<Request, { account: string; version: string }>,
  token: string,
  fetcher: typeof fetch = fetch,
) {
  if (!token) throw Error("Missing Meta credential");
  const base = "https://graph.facebook.com/" + req.version + "/";
  async function get(path: string, fields: string) {
    const r = await fetcher(base + path + "?fields=" + fields, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok)
      throw Error("Meta object verification failed (" + r.status + ")");
    return r.json();
  }
  const account = validate(
    z.object({
      account_id: id,
      currency: z.string(),
      account_status: z.number(),
    }),
    await get("act_" + req.account, "account_id,currency,account_status"),
    "Meta account",
  );
  if (
    account.account_id !== req.account ||
    (req.action !== "meta-pause" && account.account_status !== 1)
  )
    throw Error("Confirm the intended, active Meta account");
  const check = <T extends { account_id: string; id: string }>(
    record: T,
    expected: string,
  ) => {
    if (record.account_id !== req.account || record.id !== expected)
      throw Error("Meta account or asset mismatch");
    return record;
  };
  const a =
    "audience" in req
      ? check(
          validate(
            audience,
            await get(req.audience, "id,account_id,subtype,operation_status"),
            "Custom audience",
          ),
          req.audience,
        )
      : undefined;
  const s =
    "adset" in req
      ? check(
          validate(
            set,
            await get(
              req.adset,
              "id,account_id,targeting,end_time,lifetime_budget,daily_budget,campaign_id,status",
            ),
            "Ad set",
          ),
          req.adset,
        )
      : undefined;
  const item =
    "ad" in req
      ? check(
          validate(
            ad,
            await get(req.ad, "id,account_id,adset_id,creative,status"),
            "Ad",
          ),
          req.ad,
        )
      : undefined;
  const digest = s
    ? hash([account.account_id, account.currency, s, item, a?.id])
    : undefined;
  return { account, audience: a, set: s, ad: item, targetingHash: digest };
}
export type Inspection = Awaited<ReturnType<typeof inspectMeta>>;
