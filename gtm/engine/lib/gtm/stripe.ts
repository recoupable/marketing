import { z } from "zod";
import { eventSchema, type Event } from "./schema.ts";
import { validate } from "./normalize.ts";

const amount = z.number().int().nonnegative().safe();
const config = z.strictObject({
  charge: z.string().regex(/^(?:ch|py)_[A-Za-z0-9]+$/),
  journey: z.string().min(1),
  deal: z.string().min(1),
  product: z.enum(["services", "software", "api"]),
});
const refund = z.object({
  id: z.string().regex(/^re_\w+$/),
  charge: z.string(),
  amount,
  created: amount,
  status: z.string(),
  currency: z.string(),
});
const utc = (seconds: number) => new Date(seconds * 1000).toISOString();

// Restrict financial reads to named Stripe charges. Exclude pending and disputed payments and require a complete refund history.
export async function readStripe(
  raw: unknown,
  token: string,
  live: boolean,
  fetcher: typeof fetch = fetch,
) {
  const ids = validate(z.array(config).min(1).max(250), raw, "Charge links");
  if (!token || new Set(ids.map((x) => x.charge)).size !== ids.length)
    throw Error("Check Stripe credentials and duplicate charge links");
  async function read(path: string) {
    const r = await fetcher("https://api.stripe.com/v1/" + path, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw Error("Charge verification failed (" + r.status + ")");
    return r.json();
  }
  const events: Event[] = [];
  for (const link of ids) {
    const charge = validate(
      z.object({
        id: z.string(),
        status: z.string(),
        paid: z.boolean(),
        captured: z.boolean(),
        disputed: z.boolean(),
        livemode: z.boolean(),
        currency: z.string(),
        amount_captured: amount,
        amount_refunded: amount,
        created: amount,
      }),
      await read("charges/" + link.charge),
      "Stripe charge",
    );
    if (
      charge.id !== link.charge ||
      charge.livemode !== live ||
      !charge.captured ||
      charge.status !== "succeeded" ||
      !charge.paid ||
      charge.disputed
    )
      throw Error("Payment incomplete, disputed or wrong Stripe mode");
    const base = {
      payment: charge.id,
      deal: link.deal,
      product: link.product,
      journey: link.journey,
      currency: charge.currency.toUpperCase(),
      test: !live,
    };
    events.push(
      validate(
        eventSchema,
        {
          ...base,
          id: charge.id,
          kind: "payment",
          at: utc(charge.created),
          source: "Stripe charge",
          amount: charge.amount_captured,
        },
        "Payment",
      ),
    );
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
  }
  return events;
}
