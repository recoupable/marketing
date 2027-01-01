import { z } from "zod";
import { eventSchema, type Event } from "./schema.ts";
import { validate } from "./normalize.ts";
import type { Crm } from "./attio.ts";
import type { inquiries } from "./inquiries.ts";

const link = z.strictObject({
  journey: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9.:-]{0,150}$/),
  note: z.string().min(1),
  deal: z.string().optional(),
  reviewedOn: z.iso.date(),
  evidence: z.string().min(2).max(500),
  funnel: z.string().regex(/^F\d{2,3}$/),
  decisionAt: z.iso.datetime({ offset: true }).optional(),
});
function touch(raw?: string) {
  if (!raw) return;
  const fields = new Map<string, string>();
  for (const part of raw.split(";")) {
    const [k, v, extra] = part.split("=").map((s) => s.trim());
    if (!k || !v || extra !== undefined || fields.has(k)) return;
    fields.set(k, v);
  }
  const medium = fields.get("medium"),
    source = fields.get("source");
  const channel =
    medium === "organic"
      ? "organic"
      : medium === "email"
        ? "email"
        : medium === "paid" &&
            source &&
            ["meta", "linkedin", "google"].includes(source)
          ? source
          : undefined;
  const campaign = fields.get("campaign"),
    creative = fields.get("content");
  if (channel && campaign && creative)
    return { channel, campaign, creative, basis: "tracked" as const };
}

// A reviewer must resolve the identity. A name, email match or nearby timestamp is never a deal join.
export function journeys(
  raw: unknown,
  snapshots: Crm[],
  inbox: ReturnType<typeof inquiries>,
  asOf: string,
) {
  const links = validate(z.array(link), raw, "Journey links");
  const team = snapshots.find((s) => s.kind === "team"),
    sales = snapshots.find((s) => s.kind === "sales");
  const events: Event[] = [];
  const notes = new Set<string>(),
    deals = new Set<string>();
  for (const item of links) {
    const src = team?.website.find(
      (n) => n.id === item.note && n.type === "inquiry",
    );
    const review = inbox.queue.find((r) => r.id === item.note);
    if (
      !src ||
      !review ||
      review.repeat ||
      ![
        "check_scope",
        "services",
        "build",
        "setup",
        "prior_relationship",
      ].includes(review.disposition) ||
      item.reviewedOn > asOf ||
      item.reviewedOn < review.at ||
      notes.has(item.note)
    )
      throw Error("Invalid, ambiguous or unreviewed inquiry link");
    notes.add(item.note);
    const base = { journey: item.journey, funnel: item.funnel };
    events.push(
      validate(
        eventSchema,
        {
          ...base,
          id: "note-" + item.note,
          kind: "inquiry",
          at: src.at,
          source: review.link,
          ...touch(src.first),
        },
        "Website source",
      ),
    );
    const last = touch(src.latest);
    if (last && src.latest !== src.first && touch(src.first)) {
      events.push(
        validate(
          eventSchema,
          {
            ...base,
            id: "touch-" + item.note,
            kind: "visit",
            at: src.at,
            source: review.link,
            ...last,
          },
          "Website assist",
        ),
      );
    }
    if (!item.deal) continue;
    const deal = sales?.deals.find((d) => d.id === item.deal);
    if (!sales || !deal || deals.has(deal.id))
      throw Error("Resolve the deal ID and workspace");
    deals.add(deal.id);
    if (!item.decisionAt) continue;
    const stage = deal.stage
      ?.toLowerCase()
      .match(/^(?:closed )?(won|lost)\b/)?.[1];
    if (
      !stage ||
      !["won", "lost"].includes(stage) ||
      item.decisionAt.slice(0, 10) > asOf ||
      item.decisionAt.slice(0, 10) < deal.created ||
      Date.parse(item.decisionAt) < Date.parse(src.at)
    )
      throw Error(
        "Close date requires a matching closed deal after the inquiry",
      );
    events.push(
      validate(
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
      ),
    );
  }
  return events;
}
