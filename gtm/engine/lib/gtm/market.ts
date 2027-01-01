import { z } from "zod";
import { fresh, validate } from "./normalize.ts";
import type { Crm } from "./attio.ts";
import type { Ranked } from "./mapAccounts.ts";
import type { pipeline } from "./pipeline.ts";

const segment = z.enum(["rightsholders", "funds"]);
const review = z.strictObject({
  deal: z.string().min(1),
  company: z.string().min(1),
  segment,
  stage: z.string().min(1),
  checked: z.iso.date(),
  evidence: z.string().trim().min(8).max(700),
  offer: z.string().trim().min(4).max(300),
  next: z.string().trim().min(4).max(700),
  interest: z
    .enum(["requested_fees", "asked_for_work", "evaluate", "requalify"])
    .default("requalify"),
  rationale: z.string().trim().min(4).max(700),
  draft: z.string().max(1400).optional(),
});
export type DealReview = z.output<typeof review>;

// Never infer a buying role from a job title, sector keyword, email provider or brand name.
// Retain every record upstream for exclusions. Project only reviewed opportunities and music accounts.
export function market(
  raw: unknown,
  snapshots: Crm[],
  book: ReturnType<typeof pipeline>,
  accounts: Ranked[],
  asOf: string,
) {
  const reviewed = validate(z.array(review), raw, "Deal reviews");
  if (new Set(reviewed.map((r) => r.deal)).size !== reviewed.length)
    throw Error("Duplicate deal review");
  const identified = new Set(
    accounts
      .filter((a) => a.status === "verified" && fresh(asOf, a.checked, 30))
      .map((a) => a.domain),
  );
  const outside = { openDeals: 0, openLeads: 0, weekly: 0, stale: 0 };
  const active = book.map((b) => {
    const db = snapshots.find((s) => s.kind === b.kind)!;
    const companies = new Set(
      db.companies
        .filter(
          (c) =>
            ["Music rightsholder", "Fund / music finance"].includes(
              c.fit || "",
            ) ||
            (c.domains.length === 1 && identified.has(c.domains[0])),
        )
        .map((c) => c.id),
    );
    const people = new Set(
      db.people
        .filter((p) => p.company && companies.has(p.company))
        .map((p) => p.id),
    );
    const agency = b.agency.filter((a) => people.has(a.record));
    const weekly = b.weekly.filter((a) => companies.has(a.record));
    const deals = b.deals.flatMap((d) => {
      const r = reviewed.find((v) => v.deal === d.id);
      if (!r || d.company !== r.company || r.checked > asOf) return [];
      const stale = r.stage !== d.stage || !fresh(asOf, r.checked, 30);
      if (stale) outside.stale++;
      const rank = stale
        ? 0
        : {
            requested_fees: 85,
            asked_for_work: 60,
            evaluate: 35,
            requalify: 5,
          }[r.interest] +
          (d.stage === "Proposal" ? 12 : d.stage === "Discovery" ? 8 : 0);
      return [
        {
          ...d,
          rank,
          interest: r.interest,
          market: r.segment,
          evidence: r.evidence,
          checked: r.checked,
          stale,
          rationale: r.rationale,
          offer: r.offer,
          draft: stale || !d.open ? undefined : r.draft,
          next: stale
            ? "Refresh the stage, latest correspondence and scope before planning work"
            : r.next,
        },
      ];
    });
    outside.openDeals +=
      b.deals.filter((d) => d.open).length - deals.filter((d) => d.open).length;
    outside.openLeads +=
      b.agency.filter((d) => d.open).length -
      agency.filter((d) => d.open).length;
    outside.weekly += b.weekly.length - weekly.length;
    return { ...b, deals, agency, weekly };
  });
  return {
    book: active,
    outside,
    unmatched: reviewed.filter(
      (r) => !active.some((b) => b.deals.some((d) => d.id === r.deal)),
    ).length,
  };
}
