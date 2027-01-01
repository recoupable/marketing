import type { Crm } from "./attio.ts";
import { hash, key } from "./normalize.ts";

export const closed = (s?: string) =>
  /^(won\b|lost\b|closed\b|disqualif|churned)/i.test(s || "");

export function pipeline(snapshots: Crm[], asOf: string) {
  return snapshots.map((s) => {
    const person = new Map(s.people.map((p) => [p.id, p]));
    const company = new Map(s.companies.map((c) => [c.id, c]));
    const link = (object: string, id: string) =>
      "https://app.attio.com/" +
      s.workspace +
      "/" +
      object +
      "/" +
      id +
      "/overview";
    function ticket(id: string) {
      const open = s.tasks.filter((t) => t.linked.includes(id));
      const due = open.flatMap((t) => (t.due ? [t.due] : [])).sort()[0];
      return {
        tasks: open.length,
        due,
        attention: !open.length
          ? "No linked task"
          : !due
            ? "Set a due date"
            : due < asOf
              ? "Overdue"
              : "Scheduled",
      };
    }
    const deals = s.deals.map((d) => ({
      ...d,
      related: s.tasks
        .filter(
          (t) =>
            !t.linked.includes(d.id) &&
            t.linked.some((id) => id === d.company || d.people.includes(id)),
        )
        .map((t) => ({ due: t.due })),
      link: link("deal", d.id),
      open: !closed(d.stage),
      ...ticket(d.id),
      companyName: company.get(d.company || "")?.name,
      next: closed(d.stage)
        ? "Reconcile outcome"
        : d.stage === "Proposal"
          ? "Check the decision and any open commercial question"
          : d.stage === "Discovery"
            ? "Confirm the problem, owner and next conversation"
            : "Check current relationship and agree a next step",
    }));
    const agency = (s.lists.agency_leads || []).map((e) => {
      const p = person.get(e.record);
      const c = p?.company && company.get(p.company);
      return {
        ...e,
        name: p?.name || "Check person in CRM",
        companyName: c ? c.name : undefined,
        link: link("person", e.record),
        open: !closed(e.stage),
        ...ticket(e.record),
      };
    });
    const weekly = (s.lists.recoup_weekly_account_queue || []).map((e) => {
      const c = company.get(e.record);
      return {
        record: e.record,
        name: c?.name,
        domain: c?.domains[0],
        stage: c?.stage,
        kind: c?.kind,
        assigned: c?.owner,
        due: c?.due,
        next: c?.next,
        link: link("company", e.record),
        attention: !c?.next
          ? "No next step"
          : !c.due
            ? "Set a due date"
            : c.due < asOf
              ? "Review overdue"
              : "Planned",
      };
    });
    const receipts = s.website.map((w) => ({
      ...w,
      link: link("person", w.person),
      onList: agency.some((a) => a.record === w.person),
      hasTask: s.tasks.some((t) => t.linked.includes(w.person)),
      repeated:
        !!w.submission &&
        s.website.some((u) => u.id !== w.id && u.submission === w.submission),
    }));
    return {
      workspace: s.workspace,
      kind: s.kind,
      totals: s.totals,
      agency,
      deals,
      weekly,
      receipts,
    };
  });
}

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
