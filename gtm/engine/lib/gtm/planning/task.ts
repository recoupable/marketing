import type { Action, Planning, Prepared } from "./context.ts";
import { fresh } from "../normalize.ts";
import { workspace } from "./workspace.ts";
export function planTask(req: Action<"task">, inputs: Planning): Prepared {
  const { b, requireCheck, now } = inputs;
  const { current, owner, kind } = workspace(req, inputs);
  const record =
    req.object === "deals"
      ? b.book
          .find((s) => s.kind === kind)
          ?.deals.find((d) => d.id === req.record && d.open && !d.stale)
      : b.inbox.queue.find(
          (r) =>
            kind === "team" &&
            r.person === req.record &&
            r.actionable &&
            r.market &&
            fresh(b.asOf, r.checked, 30),
        ) ||
        b.book
          .find((s) => s.kind === kind)
          ?.agency.find((a) => a.record === req.record && a.open);
  requireCheck(
    record,
    "Choose an active deal, an open agency record or an eligible inquiry",
  );
  requireCheck(
    !record || !("related" in record) || record.related.length === 0,
    "Review open tasks linked to the company or deal contacts",
  );
  requireCheck(
    !current.tasks.some((t) => !t.done && t.linked.includes(req.record)),
    "Check the existing open task before scheduling another",
  );
  requireCheck(
    Date.parse(req.deadline) > now.valueOf(),
    "Use a future deadline",
  );
  const destination = "https://api.attio.com/v2/tasks";
  const target = current.workspaceId + "/" + req.object + "/" + req.record;
  const tag = req.deadline;
  const payload = {
    data: {
      content: req.content,
      format: "plaintext",
      deadline_at: req.deadline,
      is_completed: false,
      linked_records: [
        { target_object: req.object, target_record_id: req.record },
      ],
      assignees: owner,
    },
  };

  return { destination, target, tag, payload };
}
