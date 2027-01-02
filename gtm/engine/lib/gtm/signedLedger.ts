import { z } from "zod";
import { fresh, validate } from "./normalize.ts";
import type { market } from "./market.ts";
import type { attribution } from "./attribution.ts";
import { active, item } from "./agreements.ts";
export type Book = ReturnType<typeof market>["book"];
export type Attribution = ReturnType<typeof attribution>;

export function signedLedger(
  raw: unknown,
  asOf: string,
  book: Book,
  funnel: Attribution,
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
    if (deal.stale)
      throw Error(
        "Refresh focus.json for signed work. Confirm the current won stage and review date within 30 days.",
      );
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

  const missing = deals.filter(
    (d) => !ledger.some((c) => c.deal === d.id),
  ).length;

  return { missing, ledger };
}
export type Ledger = ReturnType<typeof signedLedger>["ledger"];
