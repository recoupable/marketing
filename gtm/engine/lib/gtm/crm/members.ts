import { z } from "zod";
import { validate } from "../normalize.ts";

const member = z.object({
  id: z.object({ workspace_id: z.string(), workspace_member_id: z.uuid() }),
  access_level: z.string(),
});

// Retain only the IDs that may receive an assignment in this workspace.
// https://docs.attio.com/rest-api/endpoint-reference/workspace-members/list-workspace-members
export function activeMembers(response: unknown, workspace: string) {
  const { data } = validate(
    z.object({ data: z.array(member) }),
    response,
    "Attio workspace members",
  );
  if (
    data.some((r) => r.id.workspace_id !== workspace) ||
    new Set(data.map((r) => r.id.workspace_member_id)).size !== data.length
  )
    throw Error("Conflicting Attio workspace membership");
  return data
    .filter((r) => r.access_level === "admin" || r.access_level === "member")
    .map((r) => r.id.workspace_member_id)
    .sort();
}
