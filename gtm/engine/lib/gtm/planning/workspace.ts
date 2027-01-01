import type { Action, Planning } from "./context.ts";
export function workspace(
  req: Action<"task" | "admit">,
  { src, context }: Planning,
) {
  const kind = req.action === "task" ? req.workspace : "team";
  const current = src.snapshots.find((s) => s.kind === kind);
  if (!current) throw Error("No matching CRM snapshot");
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
