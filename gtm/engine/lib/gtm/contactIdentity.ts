import type { Contact } from "./schema.ts";
import { key } from "./normalize.ts";
import { profileKey } from "./linkedinProfile.ts";
export const profile = (v?: string) => v && profileKey(v);

function crmIdentity(c: Contact) {
  return c.provider === "crm" &&
    /^https:\/\/app\.attio\.com\/[a-z0-9-]+\/person\/[a-z0-9_-]+\/overview$/i.test(
      c.source,
    )
    ? c.source.toLowerCase()
    : undefined;
}

// A matching name only identifies a possible collision. Don't move a verified
// role, address or opt-out across unproven identities.
export function sameIdentity(a: Contact, b: Contact) {
  return (
    !!(a.email && a.email === b.email) ||
    !!(a.profile && profile(a.profile) === profile(b.profile)) ||
    !!(crmIdentity(a) && crmIdentity(a) === crmIdentity(b))
  );
}
export function contactGroups(contacts: Contact[]) {
  const buckets = new Map<string, Contact[]>();
  const byIdentity = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const c of contacts) {
    const k = JSON.stringify([c.domain, key(c.name)]);
    for (const evidence of [c.email, profile(c.profile), crmIdentity(c)]) {
      if (!evidence) continue;
      const owner = byIdentity.get(evidence);
      if (owner && owner !== k) {
        conflicts.add(owner);
        conflicts.add(k);
      } else byIdentity.set(evidence, k);
    }
    const list = buckets.get(k) || [];
    list.push(c);
    buckets.set(k, list);
  }
  return [...buckets].flatMap<{ list: Contact[]; ambiguous: boolean }>(
    ([id, list]) => {
      const ambiguous =
        conflicts.has(id) ||
        list.some((a, i) => list.slice(i + 1).some((b) => !sameIdentity(a, b)));
      if (!ambiguous) return [{ list, ambiguous }];
      return list.map((c) => ({ list: [c], ambiguous }));
    },
  );
}
