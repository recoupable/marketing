import { serviceGoal } from "./serviceGoal.js";
import { d, asOf } from "./state.js";
import { websiteResults } from "./website.js";
import { campaignResults } from "./campaigns.js";
import { cashResults } from "./receipts.js";
import * as format from "./format.js";
function results() {
  return (
    signedServices(d.signed.goal) +
    websiteResults(d.inbox.web) +
    campaignResults(d.funnel) +
    cashResults(d.funnel)
  );
}
function signedServices(g) {
  return (
    format.title(
      "Measurement",
      "Signed services and cash",
      "MRR includes active retainers. ARR annualizes that rate. Fixed projects and collected cash are separate. Values stay in the original currency.",
    ) +
    format.rates() +
    serviceGoal(g) +
    format.box(
      "Recurring fees",
      d.signed.totals
        .map(
          (t) =>
            `<p>${format.fee(t.last, t.currency)} on ${format.safe(t.previous)} → ${format.fee(t.mrr, t.currency)} on ${format.safe(asOf)}. ${format.fee(t.uncredited, t.currency)} has no verified acquisition source.</p>` +
            format.table(
              ["Account", "Change", "Prior MRR", "Current MRR", "Difference"],
              t.changes.map((x) => [
                format.safe(x.company),
                format.safe(x.type),
                format.fee(x.before, t.currency),
                format.fee(x.after, t.currency),
                format.fee(x.delta, t.currency),
              ]),
              "No movements between these dates.",
            ),
        )
        .join("") +
        format.sub(
          d.signed.missing + " reviewed wins without agreement records.",
        ),
      "The annualized rate is a projection. It does not establish a guaranteed term or cash receipt.",
    ) +
    format.box(
      "Agreement register",
      format.table(
        ["Account", "Service", "Term", "Fee", "Evidence"],
        d.signed.ledger.map((r) => [
          format.url(r.link, r.company) + format.sub(r.source),
          format.safe(r.line) + format.sub(r.kind),
          format.safe(r.starts) +
            format.sub(r.ends || "Ongoing") +
            format.chip(
              r.active ? "Active" : "Outside period",
              r.active ? "ok" : "",
            ),
          format.fee(r.amount, r.currency) +
            format.sub(
              r.kind === "retainer" ? "Monthly rate" : "Entire project",
            ) +
            (r.conditional
              ? format.sub(
                  format.fee(r.conditional, r.currency) + " conditional",
                )
              : ""),
          format.safe(r.terms) +
            format.sub(
              (r.reviewDue ? "Review overdue · " : "Checked ") + r.checked,
            ),
        ]),
        "No executed agreements loaded.",
      ),
      "The fee column shows contract terms. Only incoming payments enter cash.",
    )
  );
}

export { results };
