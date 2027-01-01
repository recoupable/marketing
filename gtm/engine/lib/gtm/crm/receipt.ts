import { z } from "zod";
import { eventSchema } from "../schema.ts";
import { validate } from "../normalize.ts";
import type { Crm } from "../attio.ts";
export const link = z.strictObject({
  journey: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9.:-]{0,150}$/),
  note: z.string().min(1),
  deal: z.string().optional(),
  reviewedOn: z.iso.date(),
  evidence: z.string().min(2).max(500),
  funnel: z.string().regex(/^F\d{2,3}$/),
  decisionAt: z.iso.datetime({ offset: true }).optional(),
});

export function dealReceipt(
  item: z.output<typeof link>,
  sales: Crm | undefined,
  deals: Set<string>,
  at: string,
  asOf: string,
) {
  const base = { journey: item.journey, funnel: item.funnel };
  if (!item.deal) return;
  const deal = sales?.deals.find((d) => d.id === item.deal);
  if (!sales || !deal || deals.has(deal.id))
    throw Error("Resolve the deal ID and workspace");
  deals.add(deal.id);
  if (!item.decisionAt) return;
  const closedDay = new Date(item.decisionAt).toISOString().slice(0, 10);
  const stage = deal.stage
    ?.toLowerCase()
    .match(/^(?:closed )?(won|lost)\b/)?.[1];
  if (
    !stage ||
    !["won", "lost"].includes(stage) ||
    closedDay > asOf ||
    closedDay < deal.created ||
    Date.parse(item.decisionAt) < Date.parse(at)
  )
    throw Error("Close date requires a matching closed deal after the inquiry");
  return validate(
    eventSchema,
    {
      ...base,
      id: "deal-" + deal.id,
      kind: stage,
      deal: deal.id,
      at: item.decisionAt,
      source:
        "https://app.attio.com/" +
        sales.workspace +
        "/deal/" +
        deal.id +
        "/overview",
    },
    "Deal receipt",
  );
}
