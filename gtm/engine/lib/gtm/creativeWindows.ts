import { z } from "zod";
import { validate } from "./normalize.ts";
import { performanceSchema, type Performance } from "./schema.ts";

// One buyer touch identifies a creative, not the ad set that served it.
// Merge connected date ranges so each touch belongs to one spend window.
export function creativeWindows(
  ads: { account: string; report: Performance }[],
) {
  const latest = new Map<
    string,
    { account: string; report: Performance; rows: number[] }
  >();
  const out: Performance[] = [];
  const sorted = ads
    .map((ad, i) => ({ ...ad, row: i + 1 }))
    .sort((a, b) => a.report.from.localeCompare(b.report.from));
  for (const { account, report: p, row } of sorted) {
    const key = JSON.stringify([p.campaign, p.creative]);
    const current = latest.get(key);
    if (
      current &&
      (account !== current.account || p.currency !== current.report.currency)
    )
      throw Error(
        "Meta creative tags differ in account or currency. Assign distinct tags.",
      );
    if (!current || p.from > current.report.to) {
      latest.set(key, { account, report: p, rows: [row] });
      out.push(p);
      continue;
    }
    const r = current.report;
    current.rows.push(row);
    if (p.to > r.to) r.to = p.to;
    r.spend += p.spend;
    r.impressions += p.impressions;
    r.clicks =
      r.clicks === null || p.clicks === null ? null : r.clicks + p.clicks;
    // A person may have seen more than one ad. Per-ad reach isn't additive.
    delete r.reach;
    r.source =
      "Meta Insights · ads.json rows " +
      current.rows.join(", ") +
      " · account timezone · inline link clicks";
  }
  return validate(z.array(performanceSchema), out, "Creative performance");
}
