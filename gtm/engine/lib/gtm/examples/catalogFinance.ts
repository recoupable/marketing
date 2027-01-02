import type { Sample } from "../offers.ts";
export const catalogFinance = {
  timing: {
    service: "Post-close cash reconciliation",
    title: "What happened to the missing $8,000?",
    decision:
      "Before revising a catalog forecast, compare the period the music earned money with the date the cash arrived.",
    rows: [
      ["Model · October", "$24,000", "Expected earnings, all territories"],
      ["Statement · line 18", "$16,000", "October earnings paid in December"],
      ["Statement · line 43", "$8,000", "October earnings due in January"],
      ["Bank · December", "$16,000", "Matched to line 18"],
    ],
    result:
      "The statement supports $24,000 of earnings. The $8,000 cash gap is still open. A scheduled payment is insufficient evidence of receipt.",
    owner:
      "Finance checks January deposits against line 43. If it remains unpaid after the due date, request a remittance reference.",
    pilot:
      "Match one period across the model, statement and remittance. Deliver a dated list of timing differences and unresolved amounts.",
  },
  spike: {
    service: "Catalog diligence review",
    title: "What changes if the release spike fades?",
    decision:
      "Two reviewers have the same three royalty statements. Only one assumes the launch uplift will repeat.",
    rows: [
      ["April · row 8", "$4,000", "Ordinary catalog income"],
      ["May · row 8", "$10,000", "Includes $6,000 of launch income"],
      ["June · row 8", "$4,000", "Back at the April level"],
      [
        "Review A vs B",
        "$6,000 vs $4,000",
        "Monthly average with and without the uplift",
      ],
    ],
    result:
      "The $2,000 monthly difference comes entirely from one assumption. The statements alone cannot establish which view will hold.",
    owner:
      "The analyst keeps the original row intact and records the adjustment separately. Check the next statement against both cases.",
    pilot:
      "Rebuild two scenarios for one catalog. Hand over a source-linked adjustment log with the assumptions that need approval.",
  },
  handoff: {
    service: "Acquisition handoff",
    title: "What should the first statement test?",
    decision:
      "A catalog changes hands on July 1. Carry the assumptions that affected the purchase model into the first reporting cycle.",
    rows: [
      ["Model · track R-7", "$3,000", "Expected monthly earnings after close"],
      [
        "April–June review",
        "$5,000 average",
        "Temporary campaign added $2,000 per month.",
      ],
      ["July statement", "$3,400", "First full earning period after transfer"],
      ["Variance", "+$400", "Compare against the adjusted expectation."],
    ],
    result:
      "The first month is $400 above the adjusted model and $1,600 below the earlier average. Both comparisons have a traceable explanation.",
    owner:
      "Catalog operations checks the July earning period on the first October statement. The deal analyst reviews the next two months before revising the assumption.",
    pilot:
      "Take the five assumptions that most affected a deal and pair each with an owner, an evidence source and the first check date.",
  },
  totals: {
    service: "Royalty reconciliation",
    title: "Why is the imported total different?",
    decision:
      "Check the same earning period and currency before comparing a statement with an import.",
    rows: [
      ["Source · USD", "$8,400", "42 source rows"],
      ["Import · USD", "$8,250", "41 imported rows"],
      ["Exception · line 14", "$150", "Recording ID contains a leading zero."],
    ],
    result:
      "The one missing row explains the full difference. Keep its original text ID and verify the import again before signing off.",
    owner:
      "The royalty lead confirms the mapping and reruns the control total. Keep other currencies in separate checks.",
    pilot:
      "Reconcile one period and return source totals, imported totals, and a traceable exception list.",
  },
} satisfies Record<string, Sample>;
