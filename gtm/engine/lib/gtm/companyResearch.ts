import type { Ledger } from "./research.ts";
import { readFileSync } from "node:fs";
import { accountSchema, contactSchema } from "./schema.ts";
import { domain, key, rows, validate } from "./normalize.ts";

export function addCompanyResearch(ledger: Ledger) {
  const { accounts, contacts, links, unresolved } = ledger;
  const companyFiles = new URL(
    "../../../research/music-rights/companies/",
    import.meta.url,
  );
  const prefix = "2026-09-13-music-executive-";
  const read = (name: string, columns: string[]) =>
    rows(
      readFileSync(new URL(prefix + name + ".csv", companyFiles), "utf8"),
      columns,
    );
  const byName = new Map<string, string>();
  for (const r of read("evidence", [
    "companyname",
    "companywebsite",
    "source_quote",
    "verified_on",
    "review_status",
    "priority",
    "segment",
    "source_url",
  ])) {
    const host = domain(r.companywebsite);
    if (!host || byName.has(key(r.companyname)))
      throw Error(
        "Unresolved or duplicate research company. Inspect the evidence CSV.",
      );
    byName.set(key(r.companyname), host);
    accounts.push(
      validate(
        accountSchema,
        {
          domain: host,
          name: r.companyname,
          segment: r.segment,
          checked: r.verified_on,
          priority: r.priority === "1",
          fact: r.source_quote,
          context: r.qualification_note || undefined,
          source: r.source_url,
          status: r.review_status === "company_verified" ? "verified" : "hold",
        },
        "Company research",
      ),
    );
  }
  for (const r of read("relationships", [
    "company_a",
    "company_b",
    "relationship",
    "audience_implication",
    "source_url",
  ])) {
    links.push({
      a: r.company_a,
      b: r.company_b,
      kind: r.relationship,
      note: r.audience_implication,
      source: r.source_url,
    });
  }
  for (const r of read("decision-makers", [
    "companyname",
    "executive_name",
    "title_as_published",
    "source_url",
    "verified_on",
  ])) {
    const host = byName.get(key(r.companyname));
    if (!host) {
      unresolved.push({
        name: r.executive_name,
        reason: "No exact employer in company evidence",
        source: r.source_url,
      });
      continue;
    }
    contacts.push(
      validate(
        contactSchema,
        {
          domain: host,
          name: r.executive_name,
          title: r.title_as_published,
          source: r.source_url,
          checked: r.verified_on,
        },
        "Role research",
      ),
    );
  }
}
