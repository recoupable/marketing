import { readdirSync } from "node:fs";
import type { Store } from "./storage.ts";
import { demoCrm } from "./demo/crm.ts";
import { demoMarketing } from "./demo/marketing.ts";
import { demoCompanies } from "./demo/companies.ts";
import { demoJourney } from "./demo/journey.ts";
// A fictional record at each stage, including an opted-out contact, a customer, a referral and an expired signal.
export function demo(dir: Store, asOf: string, includeWin = true) {
  if (readdirSync(dir.root).some((n) => n !== "operation.lock"))
    throw Error("Use an empty private directory for the demo");
  const date = (days: number) =>
    new Date(Date.parse(asOf) - days * 86400000).toISOString().slice(0, 10);
  const timed = (days: number) => date(days) + "T12:00:00Z";

  const input = {
    ...demoMarketing(asOf, date, demoCompanies(asOf)),
    ...demoJourney(date, timed),
  };
  const win = {
    deal: "agreement-1",
    company: "label",
    stage: "Won",
    segment: "rightsholders",
    checked: asOf,
    evidence: "Fictional label with a signed monthly reporting service.",
    offer: "Reporting service",
    next: "Check the first statement",
    rationale: "Recurring close reviews.",
  };
  if (includeWin)
    dir.save("agreements.json", [
      {
        id: "retainer-demo",
        deal: win.deal,
        line: "Close review",
        kind: "retainer",
        signed: date(8),
        starts: date(7),
        checked: asOf,
        currency: "USD",
        amount: 125000,
        source: "Fictional signed scope",
        terms: "Fictional monthly fee, subject to notice.",
      },
    ]);
  dir.save("focus.json", [
    {
      deal: "deal",
      company: "fund",
      stage: "Proposal",
      checked: asOf,
      segment: "funds",
      evidence: "Synthetic catalog investment company.",
      offer: "Diligence pilot",
      next: "Confirm decision date",
      rationale: "The buyer requested a sample.",
    },
    ...(includeWin ? [win] : []),
  ]);
  dir.save("demo.json", { fictional: true });
  dir.save("input.json", input);
  dir.save("exclusions.json", {
    exclusions: [{ email: "kai@orchard.example" }],
  });
  demoCrm(dir, date, timed, win, includeWin);
}
