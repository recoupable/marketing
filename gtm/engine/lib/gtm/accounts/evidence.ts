import { key } from "../normalize.ts";
import { waterfall } from "../contacts.ts";
import { score } from "../score.ts";
import type { Account } from "../schema.ts";
import { buying } from "./indexes.ts";
import type { AccountGroups } from "./groups.ts";
const rankEvidence = (a: Account) =>
  Number(a.status === "verified") * 5 +
  Number(buying.includes(a.segment)) * 2 +
  Number(a.priority);

export function accountEvidence(
  host: string,
  group: Account[],
  index: AccountGroups,
) {
  const {
    crm,
    research,
    hardStop,
    activeDomains,
    blockedDomains,
    byName,
    byGroup,
    contactsByHost,
    blocked,
    input,
    asOf,
  } = index;
  group.sort(
    (a, b) =>
      Number(b.status === "verified") - Number(a.status === "verified") ||
      b.checked.localeCompare(a.checked) ||
      rankEvidence(b) - rankEvidence(a),
  );
  const a = group[0];
  const matches = crm.get(host) || [];
  const relations = research.links.filter((r) =>
    group.some((c) => [key(r.a), key(r.b)].includes(key(c.name))),
  );
  const conflicts =
    new Set(
      group.filter((x) => x.status === "verified").map((x) => key(x.name)),
    ).size > 1;
  const suppressed =
    hardStop.has(host) ||
    activeDomains.has(host) ||
    group.some((r) => r.status === "hold") ||
    [...blockedDomains].some((d) => host === d || host.endsWith("." + d));
  const hold =
    group.some((r) => (byName.get(key(r.name))?.size || 0) > 1) ||
    conflicts ||
    group.some((r) => r.group && (byGroup.get(key(r.group)) || 0) > 1) ||
    matches.some((m) => m.flags.length > 0);
  const buyers = waterfall(contactsByHost.get(host) || [], asOf, blocked);
  const selected = input.edits.filter((e) => e.domain === host);
  if (selected.length > 1)
    throw Error("Choose one current outreach contact per account");
  const buyer = buyers.find(
    (p) =>
      (p.role === "buyer" || p.role === "champion") &&
      (!selected.length || key(p.name) === key(selected[0].person)),
  );
  const scoring = score(
    a,
    input.signals.filter((s) => s.domain === host),
    asOf,
    input,
    !!buyer,
  );
  const counted = scoring.evidence
    .filter((e) => e.points > 0)
    .sort((x, y) => y.points - x.points);

  return {
    a,
    matches,
    relations,
    suppressed,
    hold,
    buyers,
    selected,
    buyer,
    scoring,
    counted,
  };
}
export type AccountEvidence = ReturnType<typeof accountEvidence>;
