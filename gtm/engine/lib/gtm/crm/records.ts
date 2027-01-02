import { record, read, refs } from "./fields.ts";
import { domain, key } from "../normalize.ts";
import type { Pages } from "./transport.ts";
export async function readRecords(
  pages: Pages,
  kind: "team" | "sales",
  excludedPeople: Set<string>,
) {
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
            currency: v.value?.[0]?.currency_code ?? undefined,
            assigned: !!read(v, "owner"),
            created: created_at.slice(0, 10),
          }),
          (r) => r.id.record_id,
        )
      : [];
  return { companies, people, allPeople, deals };
}
