import {
  box,
  table,
  safe,
  sub,
  cash,
  num,
  percent,
  fee,
  chip,
} from "./format.js";
function campaignResults(funnel) {
  return box(
    "Creative decisions",
    table(
      [
        "Creative",
        "Period",
        "Spend",
        "Impressions",
        "CTR",
        "Frequency",
        "Held meetings",
        "Qualified",
        "Cost per qualified",
        "Proposals",
        "Won",
        "Active MRR",
        "Annualized ARR",
        "Fixed fees",
        "Net cash",
        "Services cash / spend",
        "Review",
      ],
      funnel.campaigns.map((campaign) => [
        safe(campaign.creative) +
          sub(campaign.channel + " / " + campaign.campaign),
        safe(campaign.from) + sub(campaign.to),
        cash(campaign.spend, campaign.currency, 100),
        num(campaign.impressions),
        percent(campaign.ctr),
        campaign.frequency?.toFixed(2) ?? "Unknown",
        num(campaign.held),
        num(campaign.qualified),
        cash(campaign.costPerQualified, campaign.currency, 100),
        num(campaign.proposals),
        num(campaign.won),
        fee(campaign.mrr, campaign.currency),
        fee(campaign.arr, campaign.currency),
        fee(campaign.projects, campaign.currency),
        cash(campaign.net, campaign.currency, 100) +
          (campaign.net === null
            ? campaign.cashByProduct
                .map((row) =>
                  sub(row.product + " · " + cash(row.net, row.currency, 100)),
                )
                .join("")
            : ""),
        campaign.roas === null
          ? "Unknown"
          : num(Number(campaign.roas.toFixed(2))) + "×",
        chip(campaign.decision, campaign.tracked ? "" : "warn") +
          sub(campaign.source),
      ]),
      "No verified spend imported.",
    ),
    "Incomplete tracking leaves counts and returns unknown. The cash ratio uses linked service payments after refunds. Mixed products and currencies stay separate. Suggestions never change delivery.",
  );
}

export { campaignResults };
