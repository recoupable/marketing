import { salesPriority } from "./crm/priority.ts";
import type { Brief } from "./brief.ts";
import { csv } from "./normalize.ts";
export function followUpQueue(b: Brief) {
  return csv([
    [
      "system",
      "name",
      "status",
      "task",
      "due",
      "next",
      "link",
      "related_task_due",
      "related_record",
    ],
    ...b.book
      .flatMap((s) =>
        s.deals
          .filter(
            (x) =>
              x.open && (x.attention !== "Scheduled" || x.related.length > 0),
          )
          .map((x) => ({ ...x, workspace: s.workspace })),
      )
      .sort(salesPriority)
      .map((x) => [
        x.workspace,
        x.name,
        x.stage,
        x.related.length ? "Check related task first" : x.attention,
        x.due,
        x.next,
        x.link,
        x.related[0]?.due,
        x.related[0]?.url,
      ]),
    ...b.inbox.queue
      .filter((r) => r.actionable)
      .map((r) => [
        "Inbox",
        r.name,
        r.disposition,
        r.task ? "Linked task" : "Check owner",
        "",
        r.reason,
        r.link,
        "",
        "",
      ]),
    ...b.book.flatMap((s) =>
      s.agency
        .filter((x) => x.open && x.attention !== "Scheduled")
        .map((x) => [
          s.workspace,
          x.name,
          x.stage,
          x.attention,
          x.due,
          "Check previous conversation",
          x.link,
          "",
          "",
        ]),
    ),
    ...b.book.flatMap((s) =>
      s.weekly
        .filter((x) => x.attention !== "Planned")
        .map((x) => [
          s.workspace,
          x.name,
          x.stage,
          x.attention,
          x.due,
          x.next,
          x.link,
          "",
          "",
        ]),
    ),
  ]);
}
