import type { Contact } from "./schema.ts";
import { key, hash } from "./normalize.ts";
export const profile = (v?: string) => v?.replace(/\/+$/, "").toLowerCase();

// A matching name only identifies a possible collision. Don't move a verified
// role, address or opt-out across unproven identities.
function sameIdentity(a: Contact, b: Contact) {
  return (
    !!(a.email && a.email === b.email) ||
    !!(a.profile && profile(a.profile) === profile(b.profile)) ||
    (a.provider === "crm" &&
      b.provider === "crm" &&
      /^https:\/\/app\.attio\.com\/[^/]+\/person\/[^/]+\/overview$/.test(
        a.source,
      ) &&
      a.source === b.source) ||
    hash(a) === hash(b)
  );
}
export function contactGroups(contacts: Contact[]) {
  const buckets = new Map<string, Contact[]>();
  const byIdentity = new Map<string, string>();
  const conflicts = new Set<string>();
  for (const c of contacts) {
    const k = JSON.stringify([c.domain, key(c.name)]);
    for (const evidence of [c.email, profile(c.profile)]) {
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
