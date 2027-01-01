import { fresh } from "../normalize.ts";
import type { Crm } from "../attio.ts";
import { type AccountIndex, stop } from "./indexes.ts";
import type { CrmSignals } from "./crmSignals.ts";
export function companyFlags(
  c: Crm["companies"][number],
  source: CrmSignals,
  index: AccountIndex,
) {
  const {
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
  } = source;
  const { asOf, missing } = index;
  const relevant = target.has(c.id) || dealt.has(c.id);
  if (!c.domains.length && relevant) missing.push(c.name || c.id);
  const list = people.get(c.id) || [];
  const hard =
    current.has(c.id) ||
    dealt.has(c.id) ||
    stop.test([c.kind, c.stage, c.review].join(" ")) ||
    list.some(
      (p) =>
        warm.has(p.id) ||
        customers.has(p.id) ||
        agency.has(p.id) ||
        dealtPeople.has(p.id) ||
        inquired.has(p.id) ||
        p.relation === "customer",
    );
  const recent =
    (!!c.last &&
      (!Number.isFinite(Date.parse(c.last)) ||
        c.last.slice(0, 10) > asOf ||
        fresh(asOf, c.last, 30))) ||
    list.some(
      (p) =>
        !!p.last &&
        (!Number.isFinite(Date.parse(p.last)) ||
          p.last.slice(0, 10) > asOf ||
          fresh(asOf, p.last, 30)),
    );
  const link =
    "https://app.attio.com/" + s.workspace + "/company/" + c.id + "/overview";

  return { relevant, list, hard, recent, link };
}
