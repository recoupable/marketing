import { entry, read } from "./fields.ts";
import type { Pages } from "./transport.ts";
const teamLists = [
  "agency_leads",
  "valuation_leads",
  "customer_success",
  "recoup_weekly_account_queue",
];
const salesLists = [
  "target_accounts",
  "warm_leads",
  "customers",
  "active_accounts",
];
const personalLists = ["personal_brand_inquiries", "personal_brand_newsletter"];
export async function readLists(
  pages: Pages,
  kind: "team" | "sales",
  lists: string[],
) {
  const selected =
    kind === "team"
      ? teamLists
      : [...salesLists, ...personalLists.filter((x) => lists.includes(x))];
  if (selected.some((l) => !lists.includes(l)))
    throw Error(
      "Missing " +
        kind +
        " Attio list. Review the source mapping before refresh.",
    );
  const listRows: Record<string, Awaited<ReturnType<typeof readList>>> = {};
  function readList(slug: string) {
    return pages(
      "lists/" + slug + "/entries/query",
      entry,
      (r) => ({
        id: r.id.entry_id,
        record: r.parent_record_id,
        object: r.parent_object,
        stage: read(r.entry_values, "stage"),
        assigned: !!read(r.entry_values, "owner"),
        type: read(r.entry_values, "project_type"),
        created: r.created_at.slice(0, 10),
      }),
      (r) => r.id.entry_id,
    );
  }
  for (const slug of selected) listRows[slug] = await readList(slug);
  const excludedPeople = new Set(
    personalLists.flatMap((l) => (listRows[l] || []).map((r) => r.record)),
  );
  for (const l of personalLists) delete listRows[l];
  return { listRows, excludedPeople };
}
