import type { Input } from "../schema.ts";
import type { Research } from "../research.ts";
import { profileKey } from "../linkedinProfile.ts";
import { key } from "../normalize.ts";
export const stop =
  /client|customer|irrelevant|do not|do.?not.?contact|unsubscribe|identity review|closed|lost|active engagement|paying|product.user|disqualified/i;
export const buying = ["funds", "rightsholders"];
export const profileUrl = profileKey;

export function accountIndex(
  input: Input,
  research: Research,
  exclusions: Set<string>,
  asOf: string,
) {
  const accounts = [...research.accounts, ...input.accounts];
  const contacts = [...research.contacts, ...input.contacts];
  const blocked = new Set([...input.blockedEmails, ...exclusions]);
  const blockedDomains = new Set(input.blockedDomains);
  const crm = new Map<
    string,
    {
      link: string;
      name: string;
      kind?: string;
      stage?: string;
      next?: string;
      owner: boolean;
      due?: string;
      weekly: boolean;
      flags: string[];
    }[]
  >();
  const hardStop = new Set<string>();
  const links = new Map<string, string[]>();
  const priorProfiles = new Set<string>();
  const priorNames = new Set<string>();
  const activeDomains = new Set<string>();
  const allNames = new Map<string, Set<string>>();
  const groupsByDomain = new Map<string, Set<string>>();
  const nameMatch = (name: string, host: string) => {
    const hosts = allNames.get(key(name)) || new Set<string>();
    hosts.add(host);
    allNames.set(key(name), hosts);
  };
  const missing: string[] = [];
  const accountDomains = new Set(accounts.map((a) => a.domain));

  return {
    accounts,
    contacts,
    blocked,
    blockedDomains,
    crm,
    hardStop,
    links,
    priorProfiles,
    priorNames,
    activeDomains,
    allNames,
    groupsByDomain,
    nameMatch,
    missing,
    accountDomains,
    input,
    research,
    asOf,
  };
}
export type AccountIndex = ReturnType<typeof accountIndex>;
