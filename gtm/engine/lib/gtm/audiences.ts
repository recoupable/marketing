import { createHash } from "node:crypto";
import { fresh, hash } from "./normalize.ts";
import { allowed } from "./contacts.ts";
import type { Ranked } from "./mapAccounts.ts";
import type { Input } from "./schema.ts";

export function audiences(
  map: Ranked[],
  input: Input,
  asOf: string,
  crmCurrent: boolean,
) {
  const companies = map
    .filter((a) => a.music)
    .map((a) => {
      const reasons = [
        ...(a.suppressed || a.hold ? ["Protected or ambiguous"] : []),
        ...(a.needsOwner ? ["Check with the account owner"] : []),
        ...(a.relations.length && !a.group
          ? ["Review parent or operating brand"]
          : []),
        ...(a.status !== "verified" || !fresh(asOf, a.checked, 30)
          ? ["Recheck company and domain"]
          : []),
        ...(!crmCurrent ? ["Refresh CRM and exclusions"] : []),
      ];
      return {
        name: a.name,
        domain: a.domain,
        source: a.source,
        checked: a.checked,
        segment: a.segment,
        eligible: !reasons.length,
        reasons,
      };
    });
  const selected = companies.filter((c) => c.eligible);
  const members = map
    .filter(
      (a) =>
        a.music &&
        !a.hold &&
        !a.suppressed &&
        selected.some((c) => c.domain === a.domain),
    )
    .flatMap((a) =>
      a.buyers.flatMap((c) =>
        c.workEmail && (c.role === "buyer" || c.role === "champion")
          ? [{ domain: a.domain, email: c.workEmail }]
          : [],
      ),
    );
  const match = (channel: "meta" | "google" | "linkedin") => {
    const permitted = members.filter((m) =>
      allowed(input, m.email, m.domain, channel, asOf),
    );
    const digests = [
      ...new Set(
        permitted.map((m) =>
          createHash("sha256")
            .update(m.email.trim().toLowerCase())
            .digest("hex"),
        ),
      ),
    ].sort();
    return {
      channel,
      digests,
      version: hash({ channel, digests }),
      count: digests.length,
    };
  };
  return {
    companies,
    selected,
    companyVersion: hash(selected),
    workAddresses: members.length,
    matches: [match("meta"), match("google"), match("linkedin")],
  };
}
