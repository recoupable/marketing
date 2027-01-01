import type { Inspection } from "./inspectMeta.ts";
import type { Plan } from "./plan.ts";

export function checkPlacement(p: Plan, live: Inspection) {
  const r = p.request;
  const { set, ad, account, audience } = live;
  if (
    audience &&
    (audience.subtype !== "CUSTOM" || audience.operation_status?.code !== 200)
  )
    throw Error("Resolve the customer audience type or upload status");
  if (r.action === "meta-pause" && (!ad || ad.status !== "ACTIVE"))
    throw Error("Confirm the ad is currently active before pausing");
  if (r.action !== "meta-launch") return;
  if (
    !set ||
    !ad ||
    !audience ||
    set.status !== "ACTIVE" ||
    !p.context.creative ||
    ad.adset_id !== r.adset ||
    ad.creative.id !== p.context.creative ||
    ad.status !== "PAUSED" ||
    account.currency !== r.currency ||
    live.targetingHash !== r.targetingHash ||
    !set.end_time ||
    Date.parse(set.end_time) !== Date.parse(r.endsAt) ||
    !set.lifetime_budget ||
    Number(set.lifetime_budget) <= 0 ||
    Number(set.lifetime_budget) > r.maxLifetimeCents ||
    Number(set.daily_budget) > 0
  )
    throw Error(
      "Paused ad, creative, approved placement, currency, lifetime budget or dates changed",
    );
  const t = set.targeting;
  if (
    t.custom_audiences?.length !== 1 ||
    t.custom_audiences[0].id !== r.audience ||
    t.targeting_automation?.advantage_audience !== 0 ||
    t.targeting_optimization ||
    t.targeting_relaxation_types ||
    t.flexible_spec
  )
    throw Error(
      "Require only the reviewed custom audience and explicit expansion-off targeting",
    );
}
