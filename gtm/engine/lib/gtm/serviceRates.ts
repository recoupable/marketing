import { monthly, active, total, annualRate } from "./agreements.ts";
import type { Ledger } from "./signedLedger.ts";
export function serviceRates(ledger: Ledger, asOf: string) {
  const month = asOf.slice(0, 7) + "-01";
  const previous = new Date(Date.parse(month) - 86400000)
    .toISOString()
    .slice(0, 10);
  return [...new Set(ledger.map((c) => c.currency))].map((currency) => {
    const rows = ledger.filter((c) => c.currency === currency);
    const recurring = rows.filter(monthly);
    const current = recurring.filter((c) => c.active);
    const prior = recurring.filter((c) => active(c, previous));
    const mrr = total(current),
      last = total(prior);
    const changes = [...new Set([...current, ...prior].map((c) => c.deal))]
      .map((deal) => {
        const before = total(prior.filter((c) => c.deal === deal)),
          after = total(current.filter((c) => c.deal === deal));
        return {
          company: rows.find((c) => c.deal === deal)!.company,
          deal,
          before,
          after,
          delta: after - before,
          type: !before
            ? "Started"
            : !after
              ? "Ended"
              : after > before
                ? "Expanded"
                : "Reduced",
        };
      })
      .filter((c) => c.delta);
    const signed = rows.filter((c) => c.signed >= month && !monthly(c));
    const fixed = rows.filter((c) => c.kind === "fixed" && c.active);
    const arr = annualRate(mrr),
      projectFees = total(signed),
      activeProjects = total(fixed);
    const conditional = signed.reduce((n, r) => n + r.conditional, 0);
    const uncredited = total(current.filter((c) => !c.credit));
    if (
      ![
        mrr,
        last,
        arr,
        projectFees,
        activeProjects,
        conditional,
        uncredited,
      ].every(Number.isSafeInteger)
    )
      throw Error("Agreement total outside supported range");
    return {
      currency,
      mrr,
      arr,
      previous,
      last,
      changes,
      netChange: mrr - last,
      projectFees,
      conditional,
      activeProjects,
      uncredited,
      clients: new Set(current.map((c) => c.deal)).size,
    };
  });
}
