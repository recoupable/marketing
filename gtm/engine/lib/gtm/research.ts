import type { Account, Contact } from "./schema.ts";
import { addCompanyResearch } from "./companyResearch.ts";
import { addRelationships } from "./relationshipResearch.ts";
export type Ledger = {
  accounts: Account[];
  contacts: Contact[];
  unresolved: { name: string; reason: string; source: string }[];
  links: { a: string; b: string; kind: string; note: string; source: string }[];
};
// Keep the source ledger intact, including holds and evidence that has no safe company join.
export function research(include: boolean, relationships?: string) {
  const ledger: Ledger = {
    accounts: [],
    contacts: [],
    links: [],
    unresolved: [],
  };
  if (include) addCompanyResearch(ledger);
  const imported = relationships ? addRelationships(ledger, relationships) : 0;
  return { ...ledger, imported };
}
export type Research = ReturnType<typeof research>;
