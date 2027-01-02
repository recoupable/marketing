import type { demoCompanies } from "./companies.ts";
export function demoMarketing(
  asOf: string,
  date: (days: number) => string,
  accounts: ReturnType<typeof demoCompanies>,
) {
  const email = "june@orchard.example",
    domain = "orchard.example";
  const source = "https://orchard.example/news";
  return {
    includeResearch: false,
    accounts,
    priority: "music",
    signals: [
      {
        domain,
        kind: "acquisition",
        fact: "Orchard announced a catalog acquisition.",
        source,
        at: date(2),
        verified: true,
      },
      {
        domain,
        kind: "hiring",
        fact: "Orchard listed a royalty manager opening.",
        source: "https://orchard.example/careers",
        at: date(10),
        verified: true,
      },
      {
        domain: "moor.example",
        kind: "funding",
        fact: "Moor announced a new fund.",
        source: "https://moor.example/fund",
        at: date(1),
        verified: true,
      },
      {
        domain: "scale.example",
        kind: "growth",
        fact: "The business added an office.",
        source: "https://scale.example/about",
        at: date(140),
        verified: true,
      },
    ],
    contacts: [
      {
        domain,
        name: "June Grove",
        title: "COO",
        email,
        checked: asOf,
        verifiedOn: asOf,
        provider: "first-party",
        source,
        roleVerified: true,
        role: "buyer",
      },
      {
        domain,
        name: "Kai Lennox",
        title: "Rights manager",
        email: "kai@orchard.example",
        checked: asOf,
        verifiedOn: asOf,
        source,
        roleVerified: true,
        role: "champion",
      },
    ],
    sender: {
      name: "Example team",
      email: "review@demo.example",
      postal: "1 Example Way, Sample City",
      unsubscribe: "https://demo.example/opt-out",
    },
    suppressionsChecked: asOf,
    permissions: ["email", "meta"].map((channel) => ({
      email,
      domain,
      channel,
      evidence: "Fictional permission for testing.",
      confirmed: date(1),
      expires: date(-30),
      workEmailVerified: asOf,
      firstParty: true,
      status: "permitted",
    })),
  };
}
