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
function campaignResults(r) {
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
        "Qualified",
        "Won",
        "Active MRR",
        "Fixed fees",
        "Net cash",
        "Review",
      ],
      r.campaigns.map((c) => [
        safe(c.creative) + sub(c.channel + " / " + c.campaign),
        safe(c.from) + sub(c.to),
        cash(c.spend, c.currency, 100),
        num(c.impressions),
        percent(c.ctr),
        c.frequency?.toFixed(2) ?? "Unknown",
        num(c.qualified),
        num(c.won),
        fee(c.mrr, c.currency),
        fee(c.projects, c.currency),
        cash(c.net, c.currency, 100),
        chip(c.decision, c.complete ? "" : "warn") + sub(c.source),
      ]),
      "No verified spend imported.",
    ),
    "Incomplete tracking keeps downstream outcomes unknown. Review recommendations never change ad delivery.",
  );
}

export { campaignResults };
