import { monthly, total, active, annualRate } from "./agreements.ts";
export type { Agreement } from "./agreements.ts";
import { signedLedger, type Attribution, type Book } from "./signedLedger.ts";
import { serviceRates } from "./serviceRates.ts";
import { signedCampaigns } from "./signedCampaigns.ts";
import type { Input } from "./schema.ts";

// All amounts are minor units. Fixed scope billed monthly is a project and does not enter ARR.
// Amendments replace prior recurring lines on a dated boundary rather than accumulating.
export function revenue(
  raw: unknown,
  asOf: string,
  book: Book,
  funnel: Attribution,
  target?: Input["goal"],
) {
  const { ledger, missing } = signedLedger(raw, asOf, book, funnel);
  const totals = serviceRates(ledger, asOf);
  const campaigns = signedCampaigns(ledger, funnel);
  const goal =
    target &&
    (() => {
      const baseline = totals.find((t) => t.currency === target.currency);
      const known = !!baseline && !missing;
      // Project reviewed starts and ends only. Open terms may still churn. Never use unsigned pipeline.
      const atGoal = known
        ? total(
            ledger.filter(
              (r) =>
                r.currency === target.currency &&
                monthly(r) &&
                active(r, target.by),
            ),
          )
        : null;
      if (atGoal !== null && !Number.isSafeInteger(atGoal))
        throw Error("Planned amount outside supported range");
      return {
        ...target,
        arr: annualRate(target.mrr),
        atGoal,
        gap: atGoal === null ? null : Math.max(0, target.mrr - atGoal),
        past: asOf > target.by,
      };
    })();
  return { totals, ledger, campaigns, missing, goal };
}
