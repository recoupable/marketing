import { button, sub, table, safe, cash, chip, url, box } from "./format.js";
import { dialog } from "./dialog.js";
import { copyblock } from "./studioDetail.js";
import { sales } from "./state.js";
const accountButton = (a) =>
  button(a.name, "account", a.id, "link") + sub(a.domain);
const dealTable = (rows) =>
  table(
    ["Opportunity", "Stage", "Buyer signal", "Task status", "Next step"],
    rows.map((r) => [
      button(r.name || "Open deal", "deal", r.id, "link") + sub(r.market),
      safe(r.stage || "Check stage") +
        sub(r.amount != null ? "CRM " + cash(r.amount, r.currency) : ""),
      safe(r.interest.replaceAll("_", " ")) + sub(r.offer),
      chip(r.attention, r.open && r.attention !== "Scheduled" ? "warn" : "") +
        sub(r.due) +
        (r.related.length
          ? sub(r.related.length + " related task · check first")
          : ""),
      safe(r.next),
    ]),
  );
function showDeal(r) {
  dialog(
    `<span class="eyebrow">${safe(r.stage)} · ${safe(r.market)}</span><h2>${safe(r.name)}</h2>${url(r.link, "Open opportunity in Attio")}` +
      box(
        "What the buyer has asked for",
        `<p>${safe(r.rationale)}</p>${sub(r.evidence)}${sub("Reviewed " + r.checked)}`,
      ) +
      box(
        r.offer,
        `<p>${safe(r.next)}</p>${r.related.map((a) => chip("Related task · " + (a.due || "check date"), "warn")).join("")}`,
      ) +
      (r.draft
        ? copyblock(
            "Draft only · verify the latest thread and dates before use",
            r.draft,
          )
        : ""),
  );
}
const sortedSales = sales
  .filter((d) => d.open)
  .sort(
    (a, b) =>
      b.rank - a.rank ||
      Number(b.attention === "Overdue") - Number(a.attention === "Overdue") ||
      (a.due || "").localeCompare(b.due || ""),
  );

export { accountButton, dealTable, sortedSales, showDeal };
