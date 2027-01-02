import { z } from "zod";
import { validate } from "../normalize.ts";
import type { Plan } from "../plan.ts";
import { postReceipt } from "../posts.ts";
import { candidate } from "./candidate.ts";
import { metaReference } from "./metaReference.ts";
import type { Brief } from "../brief.ts";
import type { Store } from "../storage.ts";

export function providerReference(
  p: Plan,
  b: Brief,
  dir: Store,
  result: unknown,
  now: Date,
): string {
  const r = p.request;
  if (r.action === "export")
    throw Error("A local export has no remote provider");
  if (r.action === "task")
    return validate(
      z.object({ data: z.object({ id: z.object({ task_id: z.uuid() }) }) }),
      result,
      "Attio task",
    ).data.id.task_id;
  else if (r.action === "admit") {
    const entry = validate(
      z.object({
        data: z.object({
          id: z.object({ entry_id: z.uuid() }),
          parent_record_id: z.string(),
        }),
      }),
      result,
      "Attio admission",
    ).data;
    if (!p.target.endsWith("/" + entry.parent_record_id))
      throw Error("Record mismatch");
    return entry.id.entry_id;
  } else if (r.action === "post")
    return postReceipt(result, r, String(p.payload.caption));
  else if (r.action === "email")
    return validate(z.object({ id: z.uuid() }), result, "Resend response").id;
  else if (r.action === "enrich") {
    const pick = candidate(result, p.target);
    const reference = "candidate-" + p.version + ".json";
    dir.save(reference, {
      ...pick,
      account: r.account,
      name: r.name,
      domain: p.target,
      provider: "getleads",
      at: now.toISOString(),
      verificationRequired: true,
    });

    return reference;
  }
  return metaReference(r, b, result);
}
