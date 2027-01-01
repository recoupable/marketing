import { d, h } from "./state.js";
import { title, box, table, safe, num, sub } from "./format.js";
function sources() {
  const o = d.overlap;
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
        d.book.map((b, i) => [
          safe(b.workspace),
          safe(h.attio[i]?.at),
          num(b.totals.people),
          num(b.totals.companies),
          num(b.totals.deals),
        ]),
        "No CRM snapshots.",
      ) +
        (o
          ? `<p>${num(o.contactPairs)} contact pairs and ${num(o.companyPairs)} company pairs have unique exact keys across workspaces. ${num(o.dealOverlaps.length)} deal overlaps use a direct person link. No records were merged.</p>`
          : "") +
        sub(
          "CRM and exclusions " +
            (h.crmCurrent ? "checked" : "incomplete or stale") +
            " · " +
            h.exclusions +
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
            h.evidence.checked
              ? h.evidence.renewed +
                " confirmed of " +
                h.evidence.checked +
                " · " +
                h.evidence.changed +
                " changed · " +
                h.evidence.unavailable +
                " unavailable · " +
                h.evidence.manual +
                " manual review · " +
                safe(h.evidence.asOf)
              : "Not checked",
          ],
          ["Relationship research", num(d.coverage.imported) + " rows"],
          ["Source rows to resolve", num(d.coverage.unresolved)],
          ["CRM targets missing domains", num(d.map.missing.length)],
          ["Signals missing account", num(d.map.unmatchedSignals)],
          [
            "TAM Map team API",
            h.tam
              ? num(h.tam.records) + " records · " + safe(h.tam.asOf)
              : "No hosted import",
          ],
          [
            "Public hiring boards",
            h.jobs
              ? h.jobs.boards +
                " boards · " +
                h.jobs.count +
                " signals · " +
                safe(h.jobs.asOf) +
                (h.jobs.current ? "" : " · stale")
              : "Not loaded",
          ],
          [
            "Channel permissions",
            h.permissions
              ? "Suppression review current"
              : "Needs a current suppression review",
          ],
          ["Sender", h.sender ? "Configured" : "Unconfirmed"],
          ["Previous editorial decisions", num(d.retired) + " superseded"],
        ],
      ),
    ) +
    box(
      "Private operation",
      "<p>Use the offline build to update research. The read-only refresh checks the configured CRM sources and public boards. Export your reviews before closing the page. Only the separate operator command can act on a specific, reviewed request.</p>" +
        sub("Snapshot " + d.version.slice(0, 16)),
    )
  );
}

export { sources };
