import type { Event, Performance } from "./schema.ts";
import { hash, day } from "./normalize.ts";

function totals(events: Event[]) {
  const byCurrency = new Map<
    string,
    {
      product: string;
      currency: string;
      net: number;
      collected: number;
      refunded: number;
    }
  >();
  for (const e of events) {
    if (
      !e.product ||
      !e.currency ||
      e.amount === undefined ||
      !["payment", "refund"].includes(e.kind)
    )
      continue;
    const key = e.product + "." + e.currency;
    const t = byCurrency.get(key) || {
      product: e.product,
      currency: e.currency,
      net: 0,
      collected: 0,
      refunded: 0,
    };
    if (e.kind === "payment") t.collected += e.amount;
    else t.refunded += e.amount;
    t.net = t.collected - t.refunded;
    if (![t.net, t.collected, t.refunded].every(Number.isSafeInteger))
      throw Error("Revenue outside supported range");
    byCurrency.set(key, t);
  }
  return [...byCurrency.values()];
}

// A visit or proposal has no cash value. Count a payment once, only after a recorded win on the same deal.
export function attribution(
  events: Event[],
  performance: Performance[],
  asOf: string,
) {
  const ids = new Map<string, Event>(),
    deals = new Map<string, string>(),
    payments = new Map<string, Event>();
  const exceptions: { id: string; reason: string }[] = [];
  const journeys = new Map<string, Event[]>();
  const journeyDeals = new Map<string, string>();
  const won = new Set<string>(),
    lost = new Set<string>(),
    refunded = new Map<string, number>();
  const unique = events
    .filter((e) => !e.test)
    .sort(
      (a, b) =>
        Date.parse(a.at) - Date.parse(b.at) ||
        ["won", "payment", "refund"].indexOf(a.kind) -
          ["won", "payment", "refund"].indexOf(b.kind) ||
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
  const paths = [...journeys.entries()].map(([id, rows]) => {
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
  const counted = paths.flatMap((j) => j.events);
  const spendWindows = new Map<string, Performance[]>();
  const campaigns = performance.map((p) => {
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
    const local = money.filter((m) => m.currency === p.currency);
    const net =
      local.length && money.length === local.length
        ? local.reduce((n, m) => n + m.net, 0)
        : null;
    const qualified = count("qualified"),
      frequency = p.reach ? p.impressions / p.reach : null;
    const coverage =
      p.complete &&
      exceptions.length === 0 &&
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
      qualified: coverage ? qualified : null,
      opportunities: coverage ? count("opportunity") : null,
      won: coverage ? count("won") : null,
      net,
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
  return {
    campaigns,
    paths,
    exceptions,
    net: totals(counted),
    unknown: totals(paths.filter((x) => !x.first).flatMap((x) => x.events)),
    events: counted.length,
    uniqueWon: won.size,
    uniqueLost: lost.size,
    excludedTests: events.length - unique.length,
  };
}
