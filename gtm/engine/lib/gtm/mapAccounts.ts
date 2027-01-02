import type { Input } from "./schema.ts";
import { hash, fresh } from "./normalize.ts";
import type { Crm } from "./attio.ts";
import type { Research } from "./research.ts";

import { accountIndex, buying } from "./accounts/indexes.ts";
import { crmSignals } from "./accounts/crmSignals.ts";
import { addCrmCompanies } from "./accounts/crmCompanies.ts";
import { accountGroups } from "./accounts/groups.ts";
import { accountEvidence } from "./accounts/evidence.ts";
import { eligibility } from "./accounts/eligibility.ts";
export function mapAccounts(
  input: Input,
  research: Research,
  snapshots: Crm[],
  asOf: string,
  crmCurrent: boolean,
  exclusions: Set<string>,
) {
  const index = accountIndex(input, research, exclusions, asOf);
  for (const s of snapshots) addCrmCompanies(crmSignals(s, index), index);
  const grouped = accountGroups(index);
  const { groups, missing, contactsByHost, links } = grouped;
  const result = [...groups.entries()].map(([host, group]) => {
    const evidence = accountEvidence(host, group, grouped);
    const {
      a,
      matches,
      relations,
      suppressed,
      hold,
      buyers,
      buyer,
      scoring,
      selected,
      counted,
    } = evidence;
    return {
      ...a,
      id: "acct-" + hash(host).slice(0, 16),
      ...scoring,

      ...eligibility(evidence, index, crmCurrent),
      suppressed,
      hold,
      buyers,
      buyer,
      contacts: buyers.length,
      crm: matches,
      relations,
      warm: [
        ...new Set([
          ...group.flatMap((x) => x.warmPath || []),
          ...(links.get(host) || []),
        ]),
      ],
      sources: group.map((x) => ({
        checked: x.checked,
        fact: x.fact,
        source: x.source,
        status: x.status,
      })),
      signal: selected.length
        ? (counted.find(
            (e) => e.source === selected[0].source && e.at === selected[0].at,
          ) ?? counted[0])
        : counted[0],
      draftable:
        !suppressed &&
        !hold &&
        (!relations.length || !!a.group) &&
        buying.includes(a.segment) &&
        a.status === "verified" &&
        fresh(asOf, a.checked, 30) &&
        !!counted.length,
    };
  });
  return {
    excluded: result.filter((a) => !a.music).length,
    accounts: result
      .filter((a) => a.music)
      .sort(
        (a, b) =>
          Number(a.suppressed) - Number(b.suppressed) ||
          Number(b.ready) - Number(a.ready) ||
          b.rank - a.rank ||
          a.domain.localeCompare(b.domain),
      ),
    missing,
    unjoined: [...contactsByHost.keys()].filter((h) => !groups.has(h)),
    unmatchedSignals: input.signals.filter((s) => !groups.has(s.domain)).length,
  };
}
export type Ranked = ReturnType<typeof mapAccounts>["accounts"][number];
