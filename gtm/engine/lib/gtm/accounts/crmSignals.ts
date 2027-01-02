import type { Crm } from "../attio.ts";
import { fresh, key } from "../normalize.ts";
import { type AccountIndex, stop, profileUrl } from "./indexes.ts";
export function crmSignals(s: Crm, index: AccountIndex) {
  const {
    nameMatch,
    groupsByDomain,
    blocked,
    priorProfiles,
    priorNames,
    activeDomains,
    asOf,
  } = index;
  for (const c of s.companies)
    for (const h of c.domains) {
      if (c.name) nameMatch(c.name, h);
      if (c.group) {
        const id = s.workspace + "/" + c.group;
        const domains = groupsByDomain.get(id) || new Set<string>();
        domains.add(h);
        groupsByDomain.set(id, domains);
      }
    }
  for (const email of s.personalExclusions) blocked.add(email);
  const ids = (...lists: string[]) =>
    new Set(lists.flatMap((l) => (s.lists[l] || []).map((x) => x.record)));
  const current = ids("customer_success", "active_accounts"),
    target = ids("target_accounts", "recoup_weekly_account_queue");
  const customers = ids("customers"),
    agency = ids("agency_leads"),
    warm = ids("warm_leads"),
    valuation = ids("valuation_leads");
  const dealt = new Set(s.deals.flatMap((d) => (d.company ? [d.company] : []))),
    dealtPeople = new Set(s.deals.flatMap((d) => d.people));
  const inquired = new Set(
    s.website.filter((w) => w.type === "inquiry").map((w) => w.person),
  );
  const people = new Map<string, Crm["people"]>();
  for (const p of s.people) {
    const invalidActivity =
      !!p.last &&
      (!Number.isFinite(Date.parse(p.last)) || p.last.slice(0, 10) > asOf);
    const suppressed =
      invalidActivity ||
      p.emails.some((e) => blocked.has(e)) ||
      p.unsubscribed ||
      stop.test([p.relation, p.stage, p.review].join(" ")) ||
      warm.has(p.id) ||
      customers.has(p.id) ||
      agency.has(p.id) ||
      valuation.has(p.id) ||
      dealtPeople.has(p.id) ||
      inquired.has(p.id) ||
      fresh(asOf, p.last, 30);
    if (suppressed) {
      p.emails.forEach((e) => {
        blocked.add(e);
        if (
          dealtPeople.has(p.id) ||
          customers.has(p.id) ||
          warm.has(p.id) ||
          agency.has(p.id) ||
          invalidActivity ||
          fresh(asOf, p.last, 30)
        ) {
          const host = e.split("@")[1];
          if (host) activeDomains.add(host);
        }
      });
      if (p.name && p.company)
        priorNames.add(s.workspace + "/" + p.company + "/" + key(p.name));
      if (p.profile) priorProfiles.add(profileUrl(p.profile));
    }
    if (p.company) {
      const group = people.get(p.company) || [];
      group.push(p);
      people.set(p.company, group);
    }
  }

  return {
    s,
    target,
    current,
    customers,
    warm,
    agency,
    dealt,
    dealtPeople,
    inquired,
    people,
  };
}
export type CrmSignals = ReturnType<typeof crmSignals>;
