import { agency, report, weekly, sales } from "./state.js";
import { table, url, sub, safe, chip, title, box } from "./format.js";
import { dealTable, sortedSales } from "./sales.js";
function pipeline() {
  const open = agency
    .filter((x) => x.open)
    .sort((a, b) => a.tasks - b.tasks || a.created.localeCompare(b.created));
  const rows = (arr) =>
    table(
      ["Agency lead", "Stage", "Owner", "Direct task", "List date"],
      arr.map((a) => [
        url(a.link, a.name) + sub(a.companyName),
        safe(a.stage || "Check"),
        a.assigned ? "Assigned" : "Check",
        chip(a.attention, a.open && a.attention !== "Scheduled" ? "warn" : "") +
          sub(a.due),
        safe(a.created),
      ]),
    );
  return (
    title(
      "Relationship management",
      "Pipeline follow-up",
      "Deal values come from CRM records. Sales deals and agency entries use separate record systems and can overlap.",
    ) +
    box(
      "Open deals",
      dealTable(sortedSales),
      "Buyer requests for fees rank first. Review related tasks and any scheduled meetings before acting.",
    ) +
    box(
      "Coverage",
      sub(
        report.outside.openDeals +
          " open deals and " +
          report.outside.openLeads +
          " open lead entries lack a verified fit for this market. " +
          report.outside.stale +
          " deal reviews need updating. " +
          report.unmatched +
          " reviews lack a current deal match.",
      ),
    ) +
    box(
      "Agency leads",
      rows(open),
      open.filter((a) => !a.tasks).length +
        " open entries have no task linked directly to the person.",
    ) +
    box(
      "Weekly account reviews",
      table(
        ["Account", "Status", "Due", "Next action"],
        weekly.map((task) => [
          url(task.link, task.name || "Account") + sub(task.domain),
          safe(task.stage || task.kind),
          chip(task.attention, task.attention !== "Planned" ? "warn" : "") +
            sub(task.due),
          safe(task.next || "Agree on a next step"),
        ]),
      ),
    ) +
    `<details><summary>Closed outcomes</summary>${dealTable(sales.filter((r) => !r.open))}${rows(agency.filter((x) => !x.open))}</details>`
  );
}

export { pipeline };
