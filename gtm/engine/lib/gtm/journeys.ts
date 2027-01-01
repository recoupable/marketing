import { z } from "zod";
import { eventSchema, type Event } from "./schema.ts";
import { validate } from "./normalize.ts";
import type { Crm } from "./attio.ts";
import type { inquiries } from "./inquiries.ts";
import { touch } from "./crm/touch.ts";
import { dealReceipt, link } from "./crm/receipt.ts";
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
      review.conflict ||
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
    const receipt = dealReceipt(item, sales, deals, src.at, asOf);
    if (receipt) events.push(receipt);
  }
  return events;
}
