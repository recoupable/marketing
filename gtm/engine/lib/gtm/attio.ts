import { z } from "zod";
import { validate } from "./normalize.ts";
import { attioClient } from "./crm/transport.ts";
import { readActivity } from "./crm/activity.ts";
import { readRecords } from "./crm/records.ts";
import { activeMembers } from "./crm/members.ts";
import { readLists } from "./crm/lists.ts";
export async function readAttio(
  workspace: string,
  token: string,
  kind: "team" | "sales",
  fetcher: typeof fetch = fetch,
) {
  const { query, pages } = attioClient(workspace, token, kind, fetcher);
  const identity = validate(
    z.object({ workspace_slug: z.string(), workspace_id: z.string() }),
    await query("self"),
    "Attio identity",
  );
  if (identity.workspace_slug !== workspace)
    throw Error(
      "Unexpected Attio workspace. Check the connection before continuing.",
    );
  const lists = validate(
    z.object({ data: z.array(z.object({ api_slug: z.string() })) }),
    await query("lists"),
    "Attio lists",
  ).data.map((x) => x.api_slug);
  const { listRows, excludedPeople } = await readLists(pages, kind, lists);
  const members = activeMembers(
    await query("workspace_members"),
    identity.workspace_id,
  );
  const { companies, people, allPeople, deals } = await readRecords(
    pages,
    kind,
    excludedPeople,
  );
  const { tasks, website } = await readActivity(pages, kind);
  return {
    workspace,
    workspaceId: identity.workspace_id,
    members,
    kind,
    lists: listRows,
    people,
    companies,
    tasks,
    deals,
    website,
    personalExclusions: allPeople
      .filter((p) => excludedPeople.has(p.id))
      .flatMap((p) => p.emails),
    totals: {
      companies: companies.length,
      people: allPeople.length,
      deals: deals.length,
      lists: Object.fromEntries(
        Object.entries(listRows).map(([l, r]) => [l, r.length]),
      ),
    },
  };
}
export type { Crm } from "./snapshots.ts";
