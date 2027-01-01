import { z } from "zod";
import { hash, validate } from "./normalize.ts";
import { accountSchema, type Account } from "./schema.ts";

const entry = z.strictObject({
  domain: accountSchema.shape.domain,
  source: accountSchema.shape.source,
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  state: z.enum(["current", "changed", "review", "unavailable"]),
  checked: z.iso.date(),
});
export const evidenceSchema = z.array(entry);
export type Check = z.output<typeof entry>;
const identity = (a: Account) =>
  hash([a.domain, a.name, a.segment, a.fact, a.source, a.status, a.checked]);
import { read } from "./accounts/verifyPage.ts";
// The caller supplies only the fixed public evidence CSV, never arbitrary CRM/import URLs.
// Recheck the exact business description. No event, buyer role, audience grant or customer state is inferred.
export async function checkEvidence(
  ledger: Account[],
  asOf: string,
  fetcher: typeof fetch = fetch,
) {
  const queue = ledger.filter(
    (a) =>
      a.status === "verified" && ["funds", "rightsholders"].includes(a.segment),
  );
  const result: Check[] = [];
  async function worker() {
    while (queue.length) {
      const a = queue.shift()!;
      let state: Check["state"] = "unavailable";
      try {
        state = await read(a, fetcher);
      } catch {
        /* An unreachable or unreadable page cannot renew evidence. */
      }
      result.push({
        domain: a.domain,
        source: a.source,
        fingerprint: identity(a),
        checked: asOf,
        state,
      });
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  return result.sort((a, b) => a.domain.localeCompare(b.domain));
}
export function applyEvidence(
  ledger: Account[],
  snapshot: unknown,
  asOf: string,
) {
  const checks = validate(evidenceSchema, snapshot, "Company evidence");
  if (new Set(checks.map((x) => x.fingerprint)).size !== checks.length)
    throw Error("Duplicate company checks");
  let renewed = 0;
  for (const a of ledger) {
    const c = checks.find((x) => x.fingerprint === identity(a));
    if (
      !c ||
      c.domain !== a.domain ||
      c.source !== a.source ||
      c.state !== "current" ||
      c.checked > asOf ||
      c.checked < a.checked
    )
      continue;
    a.checked = c.checked;
    renewed++;
  }
  return {
    checked: checks.length,
    renewed,
    changed: checks.filter((r) => r.state === "changed").length,
    unavailable: checks.filter((r) => r.state === "unavailable").length,
    manual: checks.filter((r) => r.state === "review").length,
    asOf: checks
      .map((c) => c.checked)
      .sort()
      .at(-1),
  };
}
