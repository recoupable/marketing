import { z } from "zod";
import { eventSchema, type Event } from "./schema.ts";
import { validate } from "./normalize.ts";

const amount = z.number().int().nonnegative().safe();
const refund = z.object({
  id: z.string().regex(/^re_\w+$/),
  charge: z.string(),
  amount,
  created: amount,
  status: z.string(),
  currency: z.string(),
});
export const utc = (seconds: number) => new Date(seconds * 1000).toISOString();

type Receipt = Pick<
  Event,
  "payment" | "deal" | "product" | "journey" | "currency" | "test"
>;
export async function refunds(
  read: (path: string) => Promise<unknown>,
  charge: {
    id: string;
    currency: string;
    amount_refunded: number;
    amount_captured: number;
  },
  base: Receipt,
) {
  const events: Event[] = [];
  let total = 0,
    cursor = "";
  const seen = new Set<string>();
  for (let page = 0; page < 50; page++) {
    const list = validate(
      z.object({ has_more: z.boolean(), data: z.array(refund) }),
      await read(
        "refunds?charge=" +
          charge.id +
          "&limit=100" +
          (cursor ? "&starting_after=" + cursor : ""),
      ),
      "Stripe refunds",
    );
    for (const r of list.data) {
      if (
        r.charge !== charge.id ||
        r.currency !== charge.currency ||
        seen.has(r.id)
      )
        throw Error("Refund identity mismatch");
      seen.add(r.id);
      if (r.status !== "succeeded") continue;
      total += r.amount;
      events.push(
        validate(
          eventSchema,
          {
            ...base,
            id: r.id,
            kind: "refund",
            at: utc(r.created),
            source: "Stripe refund",
            amount: r.amount,
          },
          "Refund",
        ),
      );
    }
    if (!list.has_more) break;
    if (!list.data.length || page === 49)
      throw Error("Incomplete refund history");
    cursor = list.data.at(-1)!.id;
  }
  if (total !== charge.amount_refunded || total > charge.amount_captured)
    throw Error("Refund total does not reconcile");
  return events;
}
