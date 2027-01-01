import { z } from "zod";
import { validate } from "../normalize.ts";
const address = z.email();
const row = z.looseObject({
  success: z.boolean(),
  data: z.unknown().optional(),
});
export function candidate(raw: unknown, domain: string) {
  const result = validate(
    z.union([
      z.array(row),
      z.object({ results: z.array(row) }).transform((r) => r.results),
      z.object({ data: z.array(row) }).transform((r) => r.data),
    ]),
    raw,
    "Enrichment response",
  );
  if (result.length !== 1) throw Error("Expected one enrichment result");
  const r = result[0],
    out = new Set<string>();
  if (r.success)
    for (const x of Array.isArray(r.data) ? r.data : [r.data]) {
      if (!x || typeof x !== "object") continue;
      const data = x as Record<string, unknown>;
      const choices = [
        data.work_email,
        data.email,
        ...(Array.isArray(data.work_emails) ? data.work_emails : []),
      ];
      for (const e of choices) {
        const v = address.safeParse(e);
        if (v.success && v.data.toLowerCase().endsWith("@" + domain))
          out.add(v.data.toLowerCase());
      }
    }
  return {
    resolved: r.success,
    candidate: out.size === 1 ? [...out][0] : undefined,
    ambiguous: out.size > 1,
  };
}
