import type { Event, Performance } from "./schema.ts";
import { hash, day } from "./normalize.ts";
import { totals } from "./cashTotals.ts";
import type { Journey } from "./attribution.ts";
export function campaignSpend(
  paths: Journey[],
  performance: Performance[],
  asOf: string,
  hasExceptions: boolean,
) {
  const spendWindows = new Map<string, Performance[]>();
  return performance.map((p) => {
    if (p.to > asOf) throw Error("Future reporting window");
    const k = hash([p.channel, p.campaign, p.creative]);
    const windows = spendWindows.get(k) || [];
    if (windows.some((w) => p.from <= w.to && p.to >= w.from))
      throw Error("Overlapping creative reporting windows");
    windows.push(p);
    spendWindows.set(k, windows);
    const cohort = paths.filter((j) => {
      const t = j.first;
      const date = t && new Date(t.at).toISOString().slice(0, 10);
      return (
        t &&
        t.channel === p.channel &&
        t.campaign === p.campaign &&
        t.creative === p.creative &&
        date >= p.from &&
        date <= p.to
      );
    });
    const count = (k: Event["kind"]) =>
      cohort.filter((j) => j.stages.includes(k)).length;
    const money = totals(cohort.flatMap((j) => j.events));
    // Mixed products or currencies cannot be represented by a single services return.
    const net =
      money.length === 1 &&
      money[0].currency === p.currency &&
      money[0].product === "services"
        ? money[0].net
        : null;
    const qualified = count("qualified"),
      frequency = p.reach ? p.impressions / p.reach : null;
    const coverage =
      p.complete &&
      !hasExceptions &&
      !paths.some(
        (j) =>
          !j.first &&
          j.stages.some((s) => ["won", "opportunity", "qualified"].includes(s)),
      );
    const mature = day(asOf, p.to) >= 5 && p.impressions >= 1000 && p.spend > 0;
    const decision = !coverage
      ? "Check tracking"
      : !mature
        ? "Collect more evidence"
        : count("won") > 0 && net === null
          ? "Reconcile receipts"
          : frequency !== null && frequency >= 4 && qualified === 0
            ? "Rotate creative for review"
            : !qualified && !count("opportunity") && !count("won")
              ? "Review a pause"
              : net !== null && net > p.spend
                ? "Test another variation"
                : "Review sales outcomes";
    return {
      ...p,
      cashByProduct: money,
      tracked: coverage,
      held: coverage ? count("held") : null,
      proposals: coverage ? count("proposal") : null,
      costPerQualified:
        coverage && qualified ? Math.round(p.spend / qualified) : null,
      qualified: coverage ? qualified : null,
      opportunities: coverage ? count("opportunity") : null,
      won: coverage ? count("won") : null,
      net: coverage ? net : null,
      roas: coverage && net !== null && p.spend ? net / p.spend : null,
      frequency,
      ctr: p.clicks !== null && p.impressions ? p.clicks / p.impressions : null,
      matchRate:
        p.audienceSize && p.matched !== undefined
          ? p.matched / p.audienceSize
          : null,
      decision,
      journeys: cohort.map((j) => j.id),
    };
  });
}
