import {
  table,
  safe,
  sub,
  url,
  chip,
  button,
  title,
  stat,
  box,
  num,
} from "./format.js";
import { report, counts } from "./state.js";
const queueTable = (rows) =>
  table(
    ["Received", "Request", "Review", "Next step"],
    rows.map((r) => [
      safe(r.at) +
        sub(
          r.repeat
            ? "Duplicate receipt"
            : r.needsReview && !r.actionable
              ? "Held for a receipt check"
              : !report.inbox.web
                ? "Website metrics unavailable"
                : r.seen
                  ? "Website matched"
                  : r.tagged
                    ? "Tagged"
                    : "No exact match in window",
        ),
      url(r.link, r.name || "CRM note") + sub(r.reason),
      chip(r.disposition.replaceAll("_", " "), r.actionable ? "warn" : "") +
        sub(
          r.onList
            ? "In agency list"
            : r.task
              ? "Linked task"
              : "No direct task",
        ),
      button(
        r.actionable ? "Review with " + r.assigned : "Details",
        "inquiry",
        r.id,
      ),
    ]),
  );
function inbox() {
  const { queue, reconciliation: r, web } = report.inbox;
  return (
    title(
      "Hand-off",
      "Website inbox",
      "Check the person and prior correspondence before routing. A matched website ID confirms capture, not fit.",
    ) +
    (r
      ? `<div class="stats">${stat(
          "Submission events",
          r.reduce((sum, row) => sum + row.events, 0),
          "With receipt IDs",
          "Inbox",
        )}${stat("Exact matches", r.filter((x) => x.matched).length, "One event and one note", "Inbox")}${stat("Already on list", r.filter((x) => x.listed).length, "Matched person", "Inbox")}${stat("Review", counts.triage, "Across all notes", "Inbox")}</div>`
      : "") +
    box(
      "Review first",
      queueTable(queue.filter((x) => x.needsReview)),
      "Read the original note before deciding whether to reply.",
    ) +
    (web
      ? box(
          "Website receipts",
          table(
            ["Path", "Receipt", "Events", "Notes", "Reconciliation"],
            r.map((x) => [
              safe(x.path),
              safe(x.lookup),
              num(x.events),
              num(x.notes),
              chip(x.matched ? "Matched" : "Check", x.matched ? "" : "warn"),
            ]),
          ),
          "UTC starting " +
            web.query.since.slice(0, 10) +
            " through the day before " +
            web.query.until.slice(0, 10) +
            ". The receipt is displayed as a short fingerprint.",
        )
      : "") +
    box(
      "All reviewed and held messages",
      queueTable(queue.filter((x) => !x.needsReview)),
      report.inbox.people +
        " people across " +
        queue.length +
        " advisory notes. Review categories stay local.",
    )
  );
}
export { inbox, queueTable };
