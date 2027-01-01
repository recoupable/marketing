import type { Event } from "./schema.ts";
import { hash } from "./normalize.ts";
export function eventLedger(events: Event[], asOf: string) {
  const ids = new Map<string, Event>(),
    deals = new Map<string, string>(),
    payments = new Map<string, Event>();
  const exceptions: { id: string; reason: string }[] = [];
  const journeys = new Map<string, Event[]>(),
    journeyDeals = new Map<string, string>();
  const won = new Set<string>(),
    lost = new Set<string>(),
    refunded = new Map<string, number>();
  const order = ["won", "payment", "refund"];
  const unique = events
    .filter((e) => !e.test)
    .sort(
      (a, b) =>
        Date.parse(a.at) - Date.parse(b.at) ||
        order.indexOf(a.kind) - order.indexOf(b.kind) ||
        a.id.localeCompare(b.id),
    );
  for (const e of unique) {
    if (ids.has(e.id)) {
      if (hash(ids.get(e.id)) !== hash(e)) throw Error("Conflicting event IDs");
      continue;
    }
    ids.set(e.id, e);
    const reject = (reason: string) => exceptions.push({ id: e.id, reason });
    if (new Date(e.at).toISOString().slice(0, 10) > asOf) {
      reject("Future event");
      continue;
    }
    if (e.deal && deals.has(e.deal) && deals.get(e.deal) !== e.journey)
      throw Error(
        "Deal spans multiple journeys. Resolve the canonical identity.",
      );
    if (e.deal) {
      if (journeyDeals.has(e.journey) && journeyDeals.get(e.journey) !== e.deal)
        throw Error(
          "Use one deal per journey to avoid ambiguous revenue attribution",
        );
      deals.set(e.deal, e.journey);
      journeyDeals.set(e.journey, e.deal);
    }
    if (e.kind === "won" && e.deal) {
      if (lost.has(e.deal)) throw Error("Conflicting deal outcomes");
      won.add(e.deal);
    }
    if (e.kind === "lost" && e.deal) {
      if (won.has(e.deal)) throw Error("Conflicting deal outcomes");
      lost.add(e.deal);
    }
    if (e.kind === "payment" && e.payment) {
      if (!e.deal || !won.has(e.deal)) {
        reject("Missing linked win");
        continue;
      }
      const prior = payments.get(e.payment);
      if (prior) {
        if (
          prior.amount !== e.amount ||
          prior.currency !== e.currency ||
          prior.deal !== e.deal ||
          prior.product !== e.product
        )
          throw Error("Conflicting payment records");
        reject("Repeated payment");
        continue;
      }
      payments.set(e.payment, e);
    }
    if (e.kind === "refund" && e.payment) {
      const original = payments.get(e.payment);
      if (
        !original ||
        original.currency !== e.currency ||
        original.deal !== e.deal ||
        original.product !== e.product
      ) {
        reject("Refund without matching payment");
        continue;
      }
      const amount = (refunded.get(e.payment) || 0) + e.amount!;
      if (amount > original.amount!)
        throw Error("Refunds exceed cash received");
      refunded.set(e.payment, amount);
    }
    const list = journeys.get(e.journey) || [];
    list.push(e);
    journeys.set(e.journey, list);
  }
  return {
    journeys,
    exceptions,
    uniqueWon: won.size,
    uniqueLost: lost.size,
    excludedTests: events.length - unique.length,
  };
}
