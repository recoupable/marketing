import { z } from "zod";
import { fresh, validate } from "./normalize.ts";
import type { Input } from "./schema.ts";
import type { market } from "./market.ts";
import type { attribution } from "./attribution.ts";

const day = z.iso.date();
const money = z.number().int().positive().safe();
const item = z
  .strictObject({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/),
    deal: z.string().min(1),
    line: z.string().trim().min(2),
    kind: z.enum(["retainer", "fixed", "one-time"]),
    signed: day,
    starts: day,
    ends: day.optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    amount: money,
    conditional: z.number().int().nonnegative().safe().default(0),
    source: z.string().trim().min(6).max(400),
    terms: z.string().trim().min(8).max(900),
    checked: day,
  })
  .refine((r) => r.kind !== "fixed" || !!r.ends)
  .refine((r) => !r.ends || r.ends >= r.starts)
  .refine(
    (r) =>
      r.conditional <= r.amount && (!r.conditional || r.kind !== "retainer"),
  )
  .refine((r) => r.checked >= r.signed);
export type Agreement = z.output<typeof item>;
type Book = ReturnType<typeof market>["book"];
type Attribution = ReturnType<typeof attribution>;
const total = (rows: Agreement[]) => rows.reduce((n, row) => n + row.amount, 0);
const latest = (x: string, y: string) => (x > y ? x : y);
const active = (r: Agreement, date: string) =>
  latest(r.signed, r.starts) <= date && (!r.ends || date <= r.ends);
const monthly = (r: Agreement) => r.kind === "retainer";

// All amounts are minor units. Fixed scope billed monthly is a project and does not enter ARR.
// Amendments replace prior recurring lines on a dated boundary rather than accumulating.
export function revenue(
  raw: unknown,
  asOf: string,
  book: Book,
  funnel: Attribution,
  target?: Input["goal"],
) {
  const contracts = validate(z.array(item), raw, "Agreements");
  const deals = book
    .flatMap((b) => b.deals)
    .filter((d) => /^(won\b|closed won\b)/i.test(d.stage ?? ""));
  const seen = new Set<string>();
  const ledger = contracts.map((c) => {
    if (c.checked > asOf || c.signed > asOf)
      throw Error("Future signature or agreement review");
    if (seen.has(c.id)) throw Error("Duplicate agreement ID");
    seen.add(c.id);
    const deal = deals.find((d) => d.id === c.deal);
    if (!deal)
      throw Error("An agreement needs a reviewed music deal marked won");
    if (
      contracts.some(
        (r) =>
          r.id !== c.id &&
          r.deal === c.deal &&
          r.line.toLowerCase() === c.line.toLowerCase() &&
          (!r.ends || r.ends >= c.starts) &&
          (!c.ends || c.ends >= r.starts),
      )
    )
      throw Error("Overlapping agreement terms");
    const path = funnel.paths.find((p) =>
      p.events.some((e) => e.deal === deal.id && e.kind === "won"),
    );
    const touch = path?.first;
    const credit =
      touch && new Date(touch.at).toISOString().slice(0, 10) <= c.signed
        ? touch
        : undefined;
    return {
      ...c,
      company: deal.name,
      link: deal.link,
      active: active(c, asOf),
      reviewDue: !fresh(asOf, c.checked, 30),
      journey: path?.id,
      credit: credit && {
        campaign: credit.campaign,
        creative: credit.creative,
        channel: credit.channel,
        at: credit.at,
      },
    };
  });
  const month = asOf.slice(0, 7) + "-01";
  const previous = new Date(Date.parse(month) - 86400000)
    .toISOString()
    .slice(0, 10);
  const totals = [...new Set(ledger.map((c) => c.currency))].map((currency) => {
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
    const arr = mrr * 12,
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
  // Campaign attribution is explicit. Don't credit a new campaign for an existing retainer.
  const campaigns = funnel.campaigns.map((p) => {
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
      matched.length > 0 && matched.every((c) => c.currency === p.currency);
    const mrr = evidence
      ? total(matched.filter((c) => c.active && monthly(c)))
      : null;
    const projects = evidence
      ? total(matched.filter((c) => !monthly(c)))
      : null;
    const decision =
      !p.complete || p.won === null
        ? "Check tracking"
        : evidence
          ? "Review signed services and margin"
          : p.won
            ? "Reconcile signed terms"
            : p.decision;
    return {
      ...p,
      mrr,
      arr: mrr === null ? null : mrr * 12,
      projects,
      decision,
    };
  });
  const missing = deals.filter(
    (d) => !ledger.some((c) => c.deal === d.id),
  ).length;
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
        arr: target.mrr * 12,
        atGoal,
        gap: atGoal === null ? null : Math.max(0, target.mrr - atGoal),
        past: asOf > target.by,
      };
    })();
  return { totals, ledger, campaigns, missing, goal };
}
