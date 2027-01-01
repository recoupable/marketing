import { readFileSync } from "node:fs";
import {
  accountSchema,
  contactSchema,
  type Account,
  type Contact,
} from "./schema.ts";
import { domain, key, rows, validate } from "./normalize.ts";

// Keep the source ledger intact, including holds and evidence that has no safe company join.
export function research(include: boolean, relationships?: string) {
  const accounts: Account[] = [],
    contacts: Contact[] = [];
  const unresolved: { name: string; reason: string; source: string }[] = [];
  const links: {
    a: string;
    b: string;
    kind: string;
    note: string;
    source: string;
  }[] = [];
  const companyFiles = new URL(
    "../../../research/music-rights/companies/",
    import.meta.url,
  );
  const read = (name: string, columns: string[]) =>
    rows(
      readFileSync(
        new URL("2026-09-13-music-executive-" + name + ".csv", companyFiles),
        "utf8",
      ),
      columns,
    );
  if (include) {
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
            status:
              r.review_status === "company_verified" ? "verified" : "hold",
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
  let imported = 0;
  if (relationships) {
    for (const r of rows(relationships, [
      "name",
      "company",
      "role_signal",
      "company_website",
      "linkedin_profile",
      "relationship_route",
      "role_evidence_date",
      "evidence_depth",
    ])) {
      imported++;
      const host = domain(r.company_website),
        route = r.relationship_route;
      const profile = r.linkedin_profile;
      if (
        !host ||
        !/^(https?:\/\/)?(www\.)?linkedin\.com\/in\//i.test(profile) ||
        /hold|entity qualification|existing client/i.test(route)
      ) {
        unresolved.push({
          name: r.name,
          reason: /hold|existing|entity/i.test(route)
            ? route
            : "Verify company domain and profile",
          source: profile,
        });
        if (host && /existing client/i.test(route))
          accounts.push(
            validate(
              accountSchema,
              {
                domain: host,
                name: r.company,
                source: profile,
                checked: r.role_evidence_date,
                fact: route,
                segment: "research",
                status: "hold",
              },
              "Client exclusion",
            ),
          );
        continue;
      }
      const direct = /direct candidate|primary candidate/i.test(route);
      const referral = /referral|secondary/i.test(route);
      const source = profile.startsWith("http")
        ? profile
        : "https://" + profile;
      accounts.push(
        validate(
          accountSchema,
          {
            domain: host,
            name: r.company,
            segment: direct ? "executives" : referral ? "partners" : "research",
            fact: r.evidence_depth + " · " + route,
            source,
            checked: r.role_evidence_date,
            status: "research",
            context: r.next_validation || undefined,
            priority: direct,
            warmPath:
              "Prior relationship research. Reconfirm before requesting an introduction.",
          },
          "Relationship research",
        ),
      );
      contacts.push(
        validate(
          contactSchema,
          {
            domain: host,
            name: r.name,
            title: r.role_signal,
            source,
            profile: source,
            checked: r.role_evidence_date,
            role: direct ? "buyer" : referral ? "referral" : "unknown",
          },
          "Relationship role",
        ),
      );
    }
  }
  return { accounts, contacts, links, unresolved, imported };
}
export type Research = ReturnType<typeof research>;
