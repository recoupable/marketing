import { z } from "zod";
import { validate } from "../normalize.ts";
import type { Request } from "../operations.ts";
import type { Brief } from "../brief.ts";
const numeric = z.string().regex(/^\d+$/);

export function metaReference(
  r: Extract<Request, { action: `meta-${string}` }>,
  b: Brief,
  result: unknown,
): string {
  if (r.action === "meta-poster") {
    const images = validate(
      z.object({
        images: z.record(
          z.string(),
          z.object({ hash: z.string().regex(/^[a-f0-9]{16,64}$/i) }),
        ),
      }),
      result,
      "Poster",
    ).images;
    if (Object.values(images).length !== 1)
      throw Error("Unexpected image result");
    return Object.values(images)[0].hash;
  } else if (r.action === "meta-match") {
    const reply = validate(
      z.object({
        audience_id: z.coerce.string(),
        num_received: z.number(),
        num_invalid_entries: z.number(),
      }),
      result,
      "Meta audience",
    );
    if (
      reply.audience_id !== r.audience ||
      reply.num_invalid_entries !== 0 ||
      reply.num_received !==
        b.lists.matches.find((m) => m.channel === "meta")!.count
    )
      throw Error("Reconcile audience upload");
    return reply.audience_id;
  } else if (r.action === "meta-pause" || r.action === "meta-launch") {
    validate(z.object({ success: z.literal(true) }), result, "Meta status");
    return r.ad;
  } else return validate(z.object({ id: numeric }), result, "Media or ad").id;
}
