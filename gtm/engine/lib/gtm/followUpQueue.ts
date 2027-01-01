import type { Brief } from "./brief.ts";
import { csv } from "./normalize.ts";
export function followUpQueue(b: Brief) {
  return csv([
    ["system", "name", "status", "task", "due", "next", "link"],
    ...b.book.flatMap((s) =>
      s.deals
        .filter((x) => x.open && x.attention !== "Scheduled")
        .map((x) => [
          s.workspace,
          x.name,
          x.stage,
          x.attention,
          x.due,
          x.next,
          x.link,
        ]),
    ),
    ...b.inbox.queue
      .filter((r) => r.actionable)
      .map((r) => [
        "Inbox",
        r.name,
        r.disposition,
        r.task ? "Linked task" : "Check owner",
        r.at,
        r.reason,
        r.link,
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
        ]),
    ),
  ]);
}
