import type { Action, Planning, Prepared } from "./context.ts";
import { fresh } from "../normalize.ts";
import { workspace } from "./workspace.ts";
export function planAdmission(
  req: Action<"admit">,
  inputs: Planning,
): Prepared {
  const { b, src, requireCheck } = inputs;
  const { current, owner } = workspace(req, inputs);
  const note = b.inbox.queue.find((r) => r.id === req.note);
  requireCheck(
    note?.market && fresh(b.asOf, note.checked, 30),
    "Confirm a rightsholder or fund with a current review",
  );
  requireCheck(
    note?.actionable &&
      ["services", "setup", "build"].includes(note.disposition),
    "Confirm a new services, setup or build inquiry before admission",
  );
  const p = current.people.find((a) => a.id === note?.person);
  requireCheck(
    p &&
      !p.unsubscribed &&
      !p.emails.some(
        (e) => src.exclusions.has(e) || src.input.blockedEmails.includes(e),
      ),
    "Resolve the person and preferences",
  );
  requireCheck(
    note && !current.lists.agency_leads.some((e) => e.record === note.person),
    "Existing agency lead or missing person",
  );
  const destination = "https://api.attio.com/v2/lists/agency_leads/entries";
  const target = current.workspaceId + "/people/" + (p?.id || "unresolved");
  const tag = "agency_leads";
  const payload = {
    data: {
      parent_object: "people",
      parent_record_id: p?.id,
      entry_values: { stage: [{ status: "New" }], owner },
    },
  };

  return { destination, target, tag, payload };
}
