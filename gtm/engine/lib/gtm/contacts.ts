import type { Input, Contact, Grant } from "./schema.ts";
import { fresh, key } from "./normalize.ts";

const quality = {
  "first-party": 5,
  crm: 4,
  public: 3,
  graphed: 2,
  getleads: 1,
  other: 0,
};
const profile = (v?: string) => v?.replace(/\/+$/, "").toLowerCase();
export function waterfall(
  contacts: Contact[],
  asOf: string,
  blocked: Set<string>,
) {
  const groups = new Map<string, Contact[]>();
  for (const c of contacts) {
    const k = key(c.name);
    const list = groups.get(k) || [];
    list.push(c);
    groups.set(k, list);
  }
  return [...groups.values()]
    .map((list) => {
      list.sort(
        (a, b) =>
          Number(b.roleVerified) - Number(a.roleVerified) ||
          b.checked.localeCompare(a.checked) ||
          quality[b.provider] - quality[a.provider],
      );
      const head = list[0];
      const roles = list.filter(
        (c) => c.roleVerified && fresh(asOf, c.checked, 60),
      );
      const profiles = new Set(list.flatMap((c) => profile(c.profile) || []));
      const choices = list.filter(
        (c) =>
          c.email &&
          c.email.endsWith("@" + head.domain) &&
          fresh(asOf, c.verifiedOn, 30) &&
          (c === head ||
            (!!c.profile && profile(c.profile) === profile(head.profile)) ||
            (c.roleVerified && c.title === head.title)),
      );
      choices.sort(
        (a, b) =>
          quality[b.provider] - quality[a.provider] ||
          b.verifiedOn!.localeCompare(a.verifiedOn!),
      );
      const conflict =
        profiles.size > 1 ||
        new Set(choices.map((c) => c.email)).size > 1 ||
        new Set(roles.map((r) => key(r.title))).size > 1;
      const hold = list.some(
        (c) => c.blocked || (c.email && blocked.has(c.email)),
      );
      const role =
        roles.length > 0 && !hold && !conflict ? roles[0].role : "unknown";
      const reason = hold
        ? "Suppressed"
        : conflict
          ? "Conflicting identity"
          : role === "unknown"
            ? "Verify role"
            : role === "referral"
              ? "Ask about an introduction"
              : !choices.length
                ? "Verify work email"
                : "Review permission";
      const choice =
        !hold && !conflict && role !== "unknown" && role !== "referral"
          ? choices[0]
          : undefined;
      return {
        name: head.name,
        title: head.title,
        profile:
          head.profile ||
          (!conflict && list.find((c) => c.profile)?.profile) ||
          undefined,
        role,
        reason,
        source: head.source,
        checked: head.checked,
        workEmail: choice?.email,
        provider: choice?.provider,
        verifiedOn: choice?.verifiedOn,
        origin: choice?.source,
        providers: [...new Set(list.map((c) => c.provider))],
      };
    })
    .sort(
      (a, b) =>
        Number(b.role === "buyer") - Number(a.role === "buyer") ||
        Number(!!b.workEmail) - Number(!!a.workEmail) ||
        a.name.localeCompare(b.name),
    );
}
export type Buyer = ReturnType<typeof waterfall>[number];

export function allowed(
  input: Input,
  email: string,
  domain: string,
  channel: Grant["channel"],
  asOf: string,
) {
  const matches = input.permissions.filter(
    (g) => g.email === email && g.channel === channel,
  );
  if (
    !fresh(asOf, input.suppressionsChecked, 1) ||
    matches.some((g) => g.status === "withdrawn")
  )
    return false;
  return matches.some(
    (g) =>
      g.domain === domain &&
      g.confirmed <= asOf &&
      g.expires >= asOf &&
      fresh(asOf, g.workEmailVerified, 30) &&
      g.status === "permitted",
  );
}
