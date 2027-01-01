import type { Ledger } from "./research.ts";
import { accountSchema, contactSchema } from "./schema.ts";
import { domain, rows, validate } from "./normalize.ts";

export function addRelationships(
  { accounts, contacts, unresolved }: Ledger,
  relationships: string,
) {
  let imported = 0;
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
    const source = new URL(
      /^https?:\/\//i.test(profile) ? profile : "https://" + profile,
    ).href;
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

  return imported;
}
