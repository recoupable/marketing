import { z } from "zod";
import { domain, key, validate } from "./normalize.ts";

const value = z.looseObject({
  status: z.object({ title: z.string() }).nullish(),
  option: z.object({ title: z.string() }).nullish(),
  value: z.unknown().optional(),
  full_name: z.string().nullish(),
  currency_value: z.number().nullish(),
  currency_code: z.string().nullish(),
  email_address: z.string().nullish(),
  target_record_id: z.string().nullish(),
  referenced_actor_id: z.string().nullish(),
  domain: z.string().nullish(),
  interacted_at: z.string().nullish(),
});
type Fields = Record<string, z.output<typeof value>[]>;
const fields = z.record(z.string(), z.array(value));
const record = z.object({
  id: z.object({ record_id: z.string() }),
  values: fields,
  created_at: z.string(),
});
const entry = z.object({
  id: z.object({ entry_id: z.string() }),
  parent_record_id: z.string(),
  parent_object: z.string(),
  created_at: z.string(),
  entry_values: fields,
});
const task = z.object({
  id: z.object({ task_id: z.string() }),
  is_completed: z.boolean(),
  deadline_at: z.string().nullable(),
  linked_records: z.array(z.object({ target_record_id: z.string() })),
});
const note = z.object({
  id: z.object({ note_id: z.string() }),
  title: z.string().nullish(),
  parent_record_id: z.string(),
  parent_object: z.string(),
  created_at: z.string(),
  content_plaintext: z.string().nullish(),
});
const read = (v: Fields, f: string) => {
  const x = v[f]?.[0];
  return (
    x?.option?.title ??
    x?.status?.title ??
    x?.full_name ??
    x?.target_record_id ??
    x?.referenced_actor_id ??
    x?.interacted_at ??
    (typeof x?.value === "string" ? x.value : undefined)
  );
};
const refs = (v: Fields, f: string) =>
  (v[f] || []).flatMap((o) => (o.target_record_id ? [o.target_record_id] : []));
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

// Only query endpoints use POST. Reject redirects and partial or repeating pages before saving a new snapshot.
export async function readAttio(
  workspace: string,
  token: string,
  kind: "team" | "sales",
  fetcher: typeof fetch = fetch,
) {
  if (!token || !workspace.match(/^[a-z0-9-]+$/))
    throw Error("Expected an Attio workspace and its read credential");
  async function query(
    path: string,
    body?: Record<string, unknown>,
  ): Promise<unknown> {
    if (body && !path.endsWith("/query"))
      throw Error("Only Attio queries are supported");
    for (let i = 0; i < 3; i++) {
      const response = await fetcher("https://api.attio.com/v2/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(45_000),
      });
      if ([429, 502, 503, 504].includes(response.status) && i < 2) {
        const pause = Number(response.headers.get("retry-after") ?? i + 1);
        if (!Number.isFinite(pause) || pause > 30)
          throw Error(
            "Attio is rate limited. Retry after its requested window.",
          );
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(pause, 1) * 1000),
        );
        continue;
      }
      if (!response.ok)
        throw Error(
          "Attio " +
            kind +
            " " +
            path.split("?")[0] +
            " returned " +
            response.status,
        );
      return response.json();
    }
    throw Error("Attio read failed");
  }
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
  async function pages<T, U>(
    path: string,
    schema: z.ZodType<T>,
    project: (r: T) => U,
    id: (r: T) => string,
    limit = 200,
  ) {
    const out: U[] = [];
    const seen = new Set<string>();
    for (let offset = 0; offset < 100000; ) {
      const result = path.endsWith("/query")
        ? await query(path, { limit, offset })
        : await query(path + "?limit=" + limit + "&offset=" + offset);
      const data = validate(
        z.object({ data: z.array(schema) }),
        result,
        "Attio " + path,
      ).data;
      for (const item of data) {
        const k = id(item);
        if (seen.has(k))
          throw Error(
            "Overlapping pages in Attio " + path + ". Retry a clean read.",
          );
        seen.add(k);
        out.push(project(item));
      }
      if (!data.length) return out;
      offset += data.length;
    }
    throw Error("Attio read exceeded the configured bound");
  }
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
  const companies = await pages(
    "objects/companies/records/query",
    record,
    ({ id, values: v }) => ({
      id: id.record_id,
      name: read(v, "name"),
      domains: [
        ...new Set((v.domains || []).flatMap((x) => domain(x.domain) || [])),
      ],
      kind: read(v, "gtm_relationship") || read(v, "account_type"),
      stage: read(v, "gtm_commercial_status"),
      fit: read(v, "gtm_fit"),
      capacity: read(v, "gtm_internal_engineering"),
      group: read(v, "gtm_account_group"),
      next: read(v, "gtm_next_action"),
      due: read(v, "gtm_next_action_date"),
      reviewed: read(v, "gtm_evidence_reviewed"),
      owner: !!(read(v, "gtm_relationship_owner") || read(v, "account_owner")),
      last:
        read(v, "gtm_last_meaningful_interaction") ||
        read(v, "last_interaction"),
      review: read(v, "crm_review_state"),
      country: v.primary_location?.[0]?.country_code as string | undefined,
    }),
    (r) => r.id.record_id,
  );
  const allPeople = await pages(
    "objects/people/records/query",
    record,
    ({ id, values: v }) => ({
      id: id.record_id,
      name: read(v, "name"),
      title: read(v, "job_title"),
      company: read(v, "company"),
      emails: (v.email_addresses || []).flatMap((o) =>
        o.email_address ? [key(o.email_address)] : [],
      ),
      last: read(v, "last_interaction"),
      relation: read(v, "relationship"),
      stage: read(v, "stage"),
      profile: read(v, "linkedin"),
      review: read(v, "crm_review_state"),
      persona: read(v, "persona"),
      unsubscribed: v.email_subscribed?.[0]?.value === false,
    }),
    (r) => r.id.record_id,
  );
  const people = allPeople.filter((p) => !excludedPeople.has(p.id));
  const deals =
    kind === "sales"
      ? await pages(
          "objects/deals/records/query",
          record,
          ({ id, values: v, created_at }) => ({
            id: id.record_id,
            name: read(v, "name"),
            stage: read(v, "stage"),
            company: read(v, "associated_company"),
            people: refs(v, "associated_people"),
            amount: v.value?.[0]?.currency_value ?? null,
            currency: v.value?.[0]?.currency_code,
            assigned: !!read(v, "owner"),
            created: created_at.slice(0, 10),
          }),
          (r) => r.id.record_id,
        )
      : [];
  const tasks = (
    await pages(
      "tasks",
      task,
      (r) => ({
        id: r.id.task_id,
        linked: r.linked_records.map((x) => x.target_record_id),
        done: r.is_completed,
        due: r.deadline_at?.slice(0, 10),
      }),
      (r) => r.id.task_id,
      100,
    )
  ).filter((t) => !t.done);
  // Only retain typed website receipts. Never persist free text, note bodies or contact details from a message.
  const website =
    kind === "team"
      ? (
          await pages(
            "notes",
            note,
            (r) => {
              if (r.parent_object !== "people") return;
              const title = r.title || "";
              const type: "inquiry" | "signup" | "roi" | "audit" | undefined =
                title.startsWith("Advisory Inquiry:")
                  ? "inquiry"
                  : title === "Website Signup"
                    ? "signup"
                    : title === "ROI Calculator"
                      ? "roi"
                      : title.startsWith("AI Readiness Audit")
                        ? "audit"
                        : undefined;
              if (!type) return;
              const body = r.content_plaintext || "";
              const tags = (label: string) =>
                body
                  .split("\n")
                  .filter((line) => line.startsWith(label))
                  .map((line) => line.slice(label.length).trim())
                  .filter((x) => /^[a-zA-Z0-9= .;_-]{1,510}$/.test(x));
              const ids = tags("Submission ID:").filter((s) =>
                /^[a-f0-9-]{12,128}$/i.test(s),
              );
              const first = tags("First visit source:"),
                latest = tags("Latest visit source:");
              return {
                id: r.id.note_id,
                person: r.parent_record_id,
                at: r.created_at,
                type,
                submission: ids.length === 1 ? ids[0] : undefined,
                first: first.length === 1 ? first[0] : undefined,
                latest: latest.length === 1 ? latest[0] : undefined,
                campaign: tags("UTM campaign:").at(-1),
                path: body.match(/^Website path: (\/[a-z0-9/-]{0,80})$/im)?.[1],
              } as const;
            },
            (r) => r.id.note_id,
            50,
          )
        ).filter((r) => r !== undefined)
      : [];
  return {
    workspace,
    workspaceId: identity.workspace_id,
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
