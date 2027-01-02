import type { Crm } from "../attio.ts";
import { hash, key } from "../normalize.ts";
// Only stable, exact keys create candidates for human reconciliation. Never carry a record ID to another workspace.
export function crosswalk(snapshots: Crm[]) {
  const team = snapshots.find((s) => s.kind === "team"),
    sales = snapshots.find((s) => s.kind === "sales");
  if (!team || !sales) return null;
  const compare = (
    a: { id: string; values: string[] }[],
    b: { id: string; values: string[] }[],
  ) => {
    const index = (xs: typeof a) => {
      const m = new Map<string, Set<string>>();
      for (const x of xs)
        for (const v of x.values) {
          if (!v.trim()) continue;
          if (!m.has(v)) m.set(v, new Set());
          m.get(v)!.add(x.id);
        }
      return m;
    };
    const left = index(a),
      right = index(b),
      pairs = new Map<string, { team: string; sales: string }>();
    let ambiguous = 0;
    for (const [v, ids] of left) {
      const other = right.get(v);
      if (!other) continue;
      if (ids.size !== 1 || other.size !== 1) {
        ambiguous++;
        continue;
      }
      const pair = { team: [...ids][0], sales: [...other][0] };
      pairs.set(hash(pair), pair);
    }
    const result = [...pairs.values()];
    const duplicates = (side: "team" | "sales") => {
      const ids = result.map((p) => p[side]);
      return new Set(ids.filter((id, i) => ids.indexOf(id) !== i));
    };
    const l = duplicates("team"),
      r = duplicates("sales");
    const candidates = result.filter((p) => !l.has(p.team) && !r.has(p.sales));
    return {
      candidates,
      ambiguous: ambiguous + result.length - candidates.length,
    };
  };
  const companies = (s: Crm) =>
    s.companies.map((c) => ({ id: c.id, values: c.domains }));
  const people = (s: Crm) =>
    s.people.map((p) => ({ id: p.id, values: p.emails.map(key) }));
  const contacts = compare(people(team), people(sales));
  const companiesByDomain = compare(companies(team), companies(sales));
  const agency = team.lists.agency_leads || [];
  const dealOverlaps = contacts.candidates.flatMap((pair) => {
    const entries = agency.filter((e) => e.record === pair.team);
    return entries.length
      ? sales.deals
          .filter((d) => d.people.includes(pair.sales))
          .map((d) => ({
            team: pair.team,
            deal: d.id,
            stage: d.stage,
            entries: entries.map((e) => e.stage),
          }))
      : [];
  });
  return {
    contactPairs: contacts.candidates.length,
    companyPairs: companiesByDomain.candidates.length,
    ambiguousContacts: contacts.ambiguous,
    ambiguousCompanies: companiesByDomain.ambiguous,
    dealOverlaps,
  };
}
