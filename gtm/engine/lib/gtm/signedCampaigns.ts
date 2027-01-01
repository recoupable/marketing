import { monthly, total, annualRate } from "./agreements.ts";
import type { Ledger, Attribution } from "./signedLedger.ts";
export function signedCampaigns(ledger: Ledger, funnel: Attribution) {
  // Campaign attribution is explicit. Don't credit a new campaign for an existing retainer.
  return funnel.campaigns.map((p) => {
    const matched = ledger.filter((c) => {
      const t = c.credit;
      if (
        !t ||
        t.channel !== p.channel ||
        t.creative !== p.creative ||
        t.campaign !== p.campaign
      )
        return false;
      const date = new Date(t.at).toISOString().slice(0, 10);
      return date >= p.from && date <= p.to;
    });
    const evidence =
      p.tracked &&
      matched.length > 0 &&
      matched.every((c) => c.currency === p.currency);
    const mrr = evidence
      ? total(matched.filter((c) => c.active && monthly(c)))
      : null;
    const projects = evidence
      ? total(matched.filter((c) => !monthly(c)))
      : null;
    const decision =
      !p.complete || p.won === null
        ? "Check tracking"
        : evidence && p.net === null
          ? "Reconcile receipts"
          : evidence
            ? "Review signed services and margin"
            : p.won
              ? "Reconcile signed terms"
              : p.decision;
    return {
      ...p,
      mrr,
      arr: mrr === null ? null : annualRate(mrr),
      projects,
      decision,
    };
  });
}
