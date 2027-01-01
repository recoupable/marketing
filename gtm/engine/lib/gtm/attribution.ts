import type { Event, Performance } from "./schema.ts";

import { totals } from "./cashTotals.ts";
import { eventLedger } from "./eventLedger.ts";
import { campaignSpend } from "./campaignSpend.ts";
// A visit or proposal has no cash value. Count a payment once, only after a recorded win on the same deal.
export function attribution(
  events: Event[],
  performance: Performance[],
  asOf: string,
) {
  const { journeys, exceptions, ...counts } = eventLedger(events, asOf);
  const paths = buyerJourneys(journeys);
  const counted = paths.flatMap((j) => j.events);

  const campaigns = campaignSpend(
    paths,
    performance,
    asOf,
    exceptions.length > 0,
  );
  return {
    campaigns,
    paths,
    exceptions,
    net: totals(counted),
    unknown: totals(paths.filter((x) => !x.first).flatMap((x) => x.events)),
    events: counted.length,

    ...counts,
  };
}
function buyerJourneys(journeys: Map<string, Event[]>) {
  return [...journeys.entries()].map(([id, rows]) => {
    const close = rows.find((e) => e.kind === "won" || e.kind === "lost");
    const touches = rows.filter(
      (e) =>
        e.basis !== "unknown" &&
        !["won", "lost", "payment", "refund"].includes(e.kind) &&
        (!close || Date.parse(e.at) <= Date.parse(close.at)),
    );
    const first = touches[0];
    const stages = [...new Set(rows.map((e) => e.kind))];
    return {
      id,
      stages,
      first,
      assists: touches.slice(1),
      net: totals(rows),
      events: rows,
    };
  });
}
export type Journey = ReturnType<typeof buyerJourneys>[number];
