import { button, sub, table, safe, cash, chip, url, box } from "./format.js";
import { dialog } from "./dialog.js";
import { copyblock } from "./studioDetail.js";
import { salesPriority } from "../crm/priority.ts";
import { sales } from "./state.js";
const accountButton = (a) =>
  button(a.name, "account", a.id, "link") + sub(a.domain);
const dealTable = (rows) =>
  table(
    ["Opportunity", "Stage", "Buyer signal", "Task status", "Next step"],
    rows.map((deal) => [
      button(deal.name || "Open deal", "deal", deal.id, "link") +
        sub(deal.market),
      safe(deal.stage || "Check stage") +
        sub(
          deal.amount != null ? "CRM " + cash(deal.amount, deal.currency) : "",
        ),
      safe(deal.interest.replaceAll("_", " ")) + sub(deal.offer),
      chip(
        deal.attention,
        deal.open && deal.attention !== "Scheduled" ? "warn" : "",
      ) +
        sub(deal.due) +
        (deal.related.length
          ? sub(deal.related.length + " related task · check first")
          : ""),
      safe(deal.next),
    ]),
  );
function showDeal(deal) {
  dialog(
    `<span class="eyebrow">${safe(deal.stage)} · ${safe(deal.market)}</span><h2>${safe(deal.name)}</h2>${url(deal.link, "Open opportunity in Attio")}` +
      box(
        "What the buyer has asked for",
        `<p>${safe(deal.rationale)}</p>${sub(deal.evidence)}${sub("Reviewed " + deal.checked)}`,
      ) +
      box(
        deal.offer,
        `<p>${safe(deal.next)}</p>${deal.related.map((task) => `<p>${chip("Related task · " + (task.due || "check date"), "warn")} ${task.url ? url(task.url, "Check the " + task.record + " in Attio") : "Check the related record in Attio"}</p>`).join("")}`,
      ) +
      (deal.draft
        ? copyblock(
            "Draft only · verify the latest thread and dates before use",
            deal.draft,
          )
        : ""),
  );
}
const sortedSales = sales.filter((deal) => deal.open).sort(salesPriority);

export { accountButton, dealTable, sortedSales, showDeal };
