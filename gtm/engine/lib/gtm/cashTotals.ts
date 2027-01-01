import type { Event } from "./schema.ts";
export function totals(events: Event[]) {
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
