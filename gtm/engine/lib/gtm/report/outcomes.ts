import type { market } from "../market.ts";
import { revenue } from "../revenue.ts";
import type { inquiries } from "../inquiries.ts";
import { attribution } from "../attribution.ts";
import { journeys } from "../journeys.ts";
import { validate } from "../normalize.ts";
import { eventSchema, performanceSchema } from "../schema.ts";
import type { Store } from "../storage.ts";
import type { Sources } from "../sources.ts";
import { z } from "zod";

export function outcomes(
  dir: Store,
  src: Sources,
  book: ReturnType<typeof market>["book"],
  inbox: ReturnType<typeof inquiries>,
) {
  const {
    input,
    snapshots,
    health: { asOf },
  } = src;
  const links = journeys(
    dir.has("journeys.json") ? dir.get("journeys.json") : [],
    snapshots,
    inbox,
    asOf,
  );
  const payments = validate(
    z.array(eventSchema),
    src.staged.get("payments.json") ??
      (dir.has("payments.json") ? dir.get("payments.json") : []),
    "Receipts",
  );
  const insights = validate(
    z.array(performanceSchema),
    src.staged.get("insights.json") ??
      (dir.has("insights.json") ? dir.get("insights.json") : []),
    "Ad data",
  );
  const attributed = attribution(
    [...input.events, ...links, ...payments],
    [...input.performance, ...insights],
    asOf,
  );
  const services = revenue(
    dir.has("agreements.json") ? dir.get("agreements.json") : [],
    asOf,
    book,
    attributed,
    input.goal,
  );
  const { campaigns, ...signed } = services;
  const funnel = { ...attributed, campaigns };
  return { signed, funnel };
}
