import type { Action, Planning } from "./context.ts";
export function workspace(
  req: Action<"task" | "admit">,
  { src, context, requireCheck }: Planning,
) {
  const kind = req.action === "task" ? req.workspace : "team";
  const current = src.snapshots.find((s) => s.kind === kind);
  if (!current) throw Error("No matching CRM snapshot");
  requireCheck(
    current.members?.includes(req.owner),
    "Confirm an active member in this Attio workspace before assigning work",
  );
  context.workspace = current.workspace;
  context.workspaceId = current.workspaceId;
  const owner = [
    {
      referenced_actor_type: "workspace-member",
      referenced_actor_id: req.owner,
    },
  ];
  return { kind, current, owner };
}
