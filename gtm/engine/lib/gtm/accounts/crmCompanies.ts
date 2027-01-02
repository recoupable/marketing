import { accountSchema } from "../schema.ts";
import type { AccountIndex } from "./indexes.ts";
import type { CrmSignals } from "./crmSignals.ts";
import { companyFlags } from "./companyFlags.ts";
import { addCrmContacts } from "./crmContacts.ts";
export function addCrmCompanies(source: CrmSignals, index: AccountIndex) {
  const { s, dealt, target } = source;
  const {
    asOf,
    crm,
    hardStop,
    accounts,
    accountDomains,
    missing,
    groupsByDomain,
  } = index;
  for (const c of s.companies) {
    const { relevant, hard, recent, link, list } = companyFlags(
      c,
      source,
      index,
    );
    for (const host of c.domains) {
      if (hard || recent) hardStop.add(host);
      if (!relevant && !accountDomains.has(host)) continue;
      if (!accountDomains.has(host) && c.name && relevant) {
        const company = accountSchema.safeParse({
          domain: host,
          name: c.name,
          source: link,
          checked: c.reviewed?.slice(0, 10) || asOf,
          segment:
            c.fit === "Music rightsholder"
              ? "rightsholders"
              : c.fit === "Fund / music finance"
                ? "funds"
                : "research",
          fact: "CRM research queue. Confirm current employer, fit and role.",
          status: "research",
          country: c.country || undefined,
        });
        if (company.success) {
          accounts.push(company.data);
          accountDomains.add(host);
        } else missing.push(c.name);
      }
      const flags: string[] = [];
      if (hard)
        flags.push(
          dealt.has(c.id) ? "Existing deal" : "CRM relationship or exclusion",
        );
      if (recent) flags.push("Recent interaction");
      if (c.domains.length > 1) flags.push("Review domain aliases");
      if (
        c.group &&
        (groupsByDomain.get(s.workspace + "/" + c.group)?.size ?? 0) > 1
      )
        flags.push("Review CRM group");
      if (
        (crm.get(host) || []).some((i) =>
          i.link.startsWith("https://app.attio.com/" + s.workspace + "/"),
        )
      )
        flags.push("Duplicate company records");
      const matches = crm.get(host) || [];
      matches.push({
        link,
        name: c.name || host,
        kind: c.kind,
        stage: c.stage,
        next: c.next,
        owner: c.owner,
        due: c.due,
        weekly: target.has(c.id),
        flags,
      });
      crm.set(host, matches);

      addCrmContacts(list, host, source, index);
    }
  }
}
