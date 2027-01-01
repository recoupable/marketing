import { report, health } from "./state.js";
import { title, box, table, safe, num, sub } from "./format.js";
function sources() {
  const overlap = report.overlap;
  return (
    title(
      "Data checks",
      "Sources and coverage",
      "This is a local snapshot. Refresh before a decision. The page makes no background requests.",
    ) +
    box(
      "Connected records",
      table(
        ["CRM", "Read at", "People", "Companies", "Deals"],
        report.book.map((workspace, i) => [
          safe(workspace.workspace),
          safe(health.attio[i]?.at),
          num(workspace.totals.people),
          num(workspace.totals.companies),
          num(workspace.totals.deals),
        ]),
        "No CRM snapshots.",
      ) +
        (overlap
          ? `<p>${num(overlap.contactPairs)} contact pairs and ${num(overlap.companyPairs)} company pairs have unique exact keys across workspaces. ${num(overlap.dealOverlaps.length)} deal overlaps use a direct person link. No records were merged.</p>`
          : "") +
        sub(
          "CRM and exclusions " +
            (health.crmCurrent ? "checked" : "incomplete or stale") +
            " · " +
            health.exclusions +
            " registry exclusions. Source counts precede personal-list exclusions.",
        ),
    ) +
    box(
      "Research coverage",
      table(
        ["Source", "Coverage"],
        [
          [
            "Company source checks",
            health.evidence.checked
              ? health.evidence.renewed +
                " confirmed of " +
                health.evidence.checked +
                " · " +
                health.evidence.changed +
                " changed · " +
                health.evidence.unavailable +
                " unavailable · " +
                health.evidence.manual +
                " manual review · " +
                safe(health.evidence.asOf)
              : "Not checked",
          ],
          ["Relationship research", num(report.coverage.imported) + " rows"],
          ["Source rows to resolve", num(report.coverage.unresolved)],
          ["CRM targets missing domains", num(report.map.missing.length)],
          ["Signals missing account", num(report.map.unmatchedSignals)],
          [
            "TAM Map team API",
            health.tam
              ? num(health.tam.records) + " records · " + safe(health.tam.asOf)
              : "No hosted import",
          ],
          [
            "Public hiring boards",
            health.jobs
              ? health.jobs.boards +
                " boards · " +
                health.jobs.count +
                " signals · " +
                safe(health.jobs.asOf) +
                (health.jobs.current ? "" : " · stale")
              : "Not loaded",
          ],
          [
            "Channel permissions",
            health.permissions
              ? "Suppression review current"
              : "Needs a current suppression review",
          ],
          ["Sender", health.sender ? "Configured" : "Unconfirmed"],
          ["Previous editorial decisions", num(report.retired) + " superseded"],
        ],
      ),
    ) +
    box(
      "Private operation",
      "<p>Use the offline build to update research. The read-only refresh checks the configured CRM sources and public boards. Export your reviews before closing the page. Only the separate operator command can act on a specific, reviewed request.</p>" +
        sub("Snapshot " + report.version.slice(0, 16)),
    )
  );
}

export { sources };
