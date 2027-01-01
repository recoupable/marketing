import type { Brief } from "./brief.ts";
import { csv } from "./normalize.ts";
export function accountDecisions(b: Brief) {
  return csv([
    [
      "id",
      "domain",
      "company",
      "segment",
      "fit",
      "signal",
      "rank",
      "next",
      "held",
      "relationship",
      "owner_review",
      "source",
      "checked",
      "observation",
      "observed_at",
      "evidence",
    ],
    ...b.map.accounts.map((a) => [
      a.id,
      a.domain,
      a.name,
      a.segment,
      a.fit,
      a.heat,
      a.rank,
      a.action,
      a.hold || a.suppressed,
      a.crm.length > 0,
      a.needsOwner ? a.ownerVersion : "",
      a.source,
      a.checked,
      a.signal?.fact,
      a.signal?.at,
      a.signal?.source,
    ]),
  ]);
}
