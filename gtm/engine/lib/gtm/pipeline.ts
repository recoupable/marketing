import type { Crm } from "./attio.ts";
import { taskStatus, relatedTasks } from "./crm/tasks.ts";
export { crosswalk } from "./crm/crosswalk.ts";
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
    const ticket = taskStatus(s, asOf);
    const deals = s.deals.map((d) => ({
      ...d,
      related: relatedTasks(s, d, link),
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
      hasTask: s.tasks.some((t) => !t.done && t.linked.includes(w.person)),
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
