import { serviceGoal } from "./serviceGoal.js";
import { report, asOf } from "./state.js";
import { websiteResults } from "./website.js";
import { campaignResults } from "./campaigns.js";
import { cashResults } from "./receipts.js";
import * as format from "./format.js";
function results() {
  return (
    signedServices(report.signed.goal) +
    websiteResults(report.inbox.web) +
    campaignResults(report.funnel) +
    cashResults(report.funnel)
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
      report.signed.totals
        .map(
          (total) =>
            `<p>Active fixed projects total ${format.fee(total.activeProjects, total.currency)} in full contract fees, including any conditional amounts.</p>` +
            `<p>${format.fee(total.last, total.currency)} on ${format.safe(total.previous)} → ${format.fee(total.mrr, total.currency)} on ${format.safe(asOf)}. ${format.fee(total.uncredited, total.currency)} has no verified acquisition source.</p>` +
            format.table(
              ["Account", "Change", "Prior MRR", "Current MRR", "Difference"],
              total.changes.map((x) => [
                format.safe(x.company),
                format.safe(x.type),
                format.fee(x.before, total.currency),
                format.fee(x.after, total.currency),
                format.fee(x.delta, total.currency),
              ]),
              "No movements between these dates.",
            ),
        )
        .join("") +
        format.sub(
          report.signed.missing + " reviewed wins without agreement records.",
        ),
      "The annualized rate is a projection. It does not establish a guaranteed term or cash receipt.",
    ) +
    format.box(
      "Agreement register",
      format.table(
        ["Account", "Service", "Term", "Fee", "Evidence"],
        report.signed.ledger.map((agreement) => [
          format.url(agreement.link, agreement.company) +
            format.sub(agreement.source),
          format.safe(agreement.line) + format.sub(agreement.kind),
          format.safe(agreement.starts) +
            format.sub(agreement.ends || "Ongoing") +
            format.chip(
              agreement.active ? "Active" : "Outside period",
              agreement.active ? "ok" : "",
            ),
          format.fee(agreement.amount, agreement.currency) +
            format.sub(
              agreement.kind === "retainer" ? "Monthly rate" : "Entire project",
            ) +
            (agreement.conditional
              ? format.sub(
                  format.fee(agreement.conditional, agreement.currency) +
                    " conditional",
                )
              : ""),
          format.safe(agreement.terms) +
            format.sub(
              (agreement.reviewDue ? "Review overdue · " : "Checked ") +
                agreement.checked,
            ),
        ]),
        "No executed agreements loaded.",
      ),
      "The fee column shows contract terms. Only incoming payments enter cash.",
    )
  );
}

export { results };
