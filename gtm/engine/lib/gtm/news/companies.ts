import { key } from "../normalize.ts";
import type { Account } from "../schema.ts";
export const words = (s: string) =>
  " " +
  key(s)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() +
  " ";
export function knownNames(
  accounts: Account[],
  aliases: { domain: string; terms: string[] }[],
) {
  const names = new Map<string, Set<string>>();
  function register(domain: string, name: string) {
    const plain = words(name);
    if (
      plain.trim().length < 3 ||
      [
        "music",
        "distribution",
        "records",
        "partners",
        "media",
        "artist",
        "publishing",
        "rights",
        "sound",
        "label",
      ].includes(plain.trim())
    )
      return;
    const domains = names.get(plain) || new Set<string>();
    domains.add(domain);
    names.set(plain, domains);
  }
  for (const a of accounts) register(a.domain, a.name);
  for (const a of aliases) {
    if (!accounts.some((x) => x.domain === a.domain))
      throw Error("News alias needs a researched company");
    for (const term of a.terms) register(a.domain, term);
  }
  return names;
}
