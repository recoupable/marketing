import type { Account, Contact } from "../schema.ts";
import { key } from "../normalize.ts";
import { profileUrl, type AccountIndex } from "./indexes.ts";
export function accountGroups(index: AccountIndex) {
  const {
    accounts,
    contacts,
    crm,
    priorProfiles,
    priorNames,
    blocked,
    allNames,
  } = index;
  // Apply exclusions across workspaces, independent of read order or which provider supplied an address.
  const groups = new Map<string, Account[]>(),
    contactsByHost = new Map<string, Contact[]>();
  for (const a of accounts) {
    const group = groups.get(a.domain) || [];
    group.push(a);
    groups.set(a.domain, group);
  }
  for (const c of contacts) {
    const list = contactsByHost.get(c.domain) || [];
    const prior = (crm.get(c.domain) || []).some((m) => {
      const seg = m.link.split("/");
      return priorNames.has(seg[3] + "/" + seg[5] + "/" + key(c.name));
    });
    list.push({
      ...c,
      blocked:
        c.blocked ||
        prior ||
        (!!c.profile && priorProfiles.has(profileUrl(c.profile))),
    });
    contactsByHost.set(c.domain, list);
  }
  const domainsByEmail = new Map<string, Set<string>>();
  for (const c of contacts)
    if (c.email) {
      const domains = domainsByEmail.get(c.email) || new Set<string>();
      domains.add(c.domain);
      domainsByEmail.set(c.email, domains);
      if (domains.size > 1 || c.blocked) blocked.add(c.email);
    }

  const byName = allNames;
  for (const r of accounts) {
    const names = byName.get(key(r.name)) || new Set<string>();
    names.add(r.domain);
    byName.set(key(r.name), names);
  }
  const byGroup = new Map<string, number>();
  for (const g of groups.values())
    for (const name of new Set(
      g.flatMap((a) => (a.group ? [key(a.group)] : [])),
    ))
      byGroup.set(name, (byGroup.get(name) || 0) + 1);

  return { ...index, groups, contactsByHost, byName, byGroup };
}
export type AccountGroups = ReturnType<typeof accountGroups>;
