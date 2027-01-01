import type { Ranked } from "../mapAccounts.ts";
import type { Model } from "./kit.ts";

// Recompute order exclusively from the fit and signal points displayed in the map.
export function researchOrder(accounts: Ranked[], model: Model) {
  return accounts
    .filter((a) => a.music && !a.suppressed && !a.hold)
    .map((a) => {
      const proof = a.evidence.filter(
        (e) =>
          e.points > 0 &&
          !/[\w.+-]+@[\w.-]+\.\w+/i.test(e.fact + " " + e.source) &&
          !a.buyers.some(
            (buyer) =>
              buyer.name.length >= 5 &&
              e.fact.toLowerCase().includes(buyer.name.toLowerCase()),
          ) &&
          ![...new URL(e.source).searchParams.keys()].some((key) =>
            /email|token|secret|password|signature|key/i.test(key),
          ) &&
          !["inquiry", "reply", "visitor", "engagement", "mandate"].includes(
            e.kind,
          ) &&
          !/(?:^|\.)(attio\.com|linkedin\.com|graphed\.cloud)$/i.test(
            new URL(e.source).hostname.replace(/\.$/, ""),
          ),
      );
      const heat = Math.min(
        100,
        proof.reduce((n, p) => n + p.points, 0),
      );

      return { a, heat, proof, priority: model.priorityOf(a.fit, heat) };
    })
    .sort(
      (x, y) =>
        y.priority - x.priority ||
        y.heat - x.heat ||
        x.a.domain.localeCompare(y.a.domain),
    );
}
