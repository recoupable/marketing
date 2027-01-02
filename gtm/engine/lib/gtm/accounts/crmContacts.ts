import type { Crm } from "../attio.ts";
import { contactSchema } from "../schema.ts";
import type { AccountIndex } from "./indexes.ts";
import type { CrmSignals } from "./crmSignals.ts";
const candidateRole =
  /CEO|President|Founder|Vice President|Director|Chief |Chair|Head of|Partner|C[FOIT]O\b|Royalt|Catalog|Chief Executive/i;

export function addCrmContacts(
  list: Crm["people"],
  host: string,
  source: CrmSignals,
  index: AccountIndex,
) {
  const { s, warm } = source;
  const { links, contacts, blocked, asOf } = index;
  for (const p of list) {
    if (warm.has(p.id))
      links.set(host, [
        ...(links.get(host) || []),
        "Warm Leads list. Verify current relationship.",
      ]);
    if (!p.name || !p.title || !candidateRole.test(p.title)) continue;
    const emails = p.emails.filter((e) => e.endsWith("@" + host));
    const prospect = contactSchema.safeParse({
      name: p.name,
      domain: host,
      title: p.title,
      source:
        "https://app.attio.com/" +
        s.workspace +
        "/person/" +
        p.id +
        "/overview",
      checked: asOf,
      provider: "crm",
      profile: p.profile?.startsWith("https://") ? p.profile : undefined,
      email: emails.length === 1 ? emails[0] : undefined,
      blocked: p.emails.some((e) => blocked.has(e)) || p.unsubscribed,
    });
    if (prospect.success) contacts.push(prospect.data);
  }
}
