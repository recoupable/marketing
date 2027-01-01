import { readdirSync } from "node:fs";
import type { Store } from "./storage.ts";
import type { Crm } from "./attio.ts";

// A fictional record at each stage, including an opted-out contact, a customer, a referral and an expired signal.
export function demo(dir: Store, asOf: string, includeWin = true) {
  if (readdirSync(dir.root).some((n) => n !== "operation.lock"))
    throw Error("Use an empty private directory for the demo");
  const date = (days: number) =>
    new Date(Date.parse(asOf) - days * 86400000).toISOString().slice(0, 10);
  const timed = (days: number) => date(days) + "T12:00:00Z";
  const email = "june@orchard.example",
    domain = "orchard.example";
  const source = "https://orchard.example/news";
  const accounts = [
    {
      name: "Orchard Rights",
      domain,
      segment: "rightsholders",
      fact: "Administers a catalog of sound recordings.",
      priority: true,
    },
    {
      name: "Moor Fund",
      domain: "moor.example",
      segment: "funds",
      fact: "Invests in music rights.",
    },
    {
      name: "Scale House",
      domain: "scale.example",
      segment: "executives",
      fact: "A regional services business.",
    },
    {
      name: "River Bureau",
      domain: "river.example",
      segment: "partners",
      fact: "Advises entertainment companies.",
    },
  ].map((a) => ({
    ...a,
    checked: asOf,
    source: "https://" + a.domain,
    status: "verified",
    country: "US",
  }));
  const input = {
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
    performance: [
      {
        channel: "linkedin",
        campaign: "fall",
        creative: "transfer",
        from: date(20),
        to: date(7),
        currency: "USD",
        spend: 20000,
        impressions: 6000,
        clicks: 45,
        leads: 1,
        reach: 3900,
        complete: true,
        source: "Fictional campaign report",
      },
    ],
    events: [
      "visit",
      "inquiry",
      "meeting",
      "held",
      "qualified",
      "opportunity",
      "proposal",
      "won",
      "payment",
      "refund",
    ].map((kind, i) => ({
      id: "event-" + i,
      at: timed(15 - i),
      kind,
      journey: "example",
      source: "Fictional ledger",
      deal: "agreement-1",
      ...(i === 0
        ? {
            channel: "linkedin",
            campaign: "fall",
            creative: "transfer",
            funnel: "F01",
            basis: "tracked",
          }
        : {}),
      ...(kind === "qualified"
        ? {
            evidence: {
              role: "COO",
              problem: "Missing titles",
              service: "Reporting",
              nextStep: "Review a sample",
            },
          }
        : {}),
      ...(i >= 8
        ? {
            amount: i === 8 ? 125000 : 25000,
            currency: "USD",
            payment: "receipt-1",
            product: "services",
          }
        : {}),
    })),
  };
  const win = {
    deal: "agreement-1",
    company: "label",
    stage: "Won",
    segment: "rightsholders",
    checked: asOf,
    evidence: "Fictional label with a signed monthly reporting service.",
    offer: "Reporting service",
    next: "Check the first statement",
    rationale: "Recurring close reviews.",
  };
  if (includeWin)
    dir.save("agreements.json", [
      {
        id: "retainer-demo",
        deal: win.deal,
        line: "Close review",
        kind: "retainer",
        signed: date(8),
        starts: date(7),
        checked: asOf,
        currency: "USD",
        amount: 125000,
        source: "Fictional signed scope",
        terms: "Fictional monthly fee, subject to notice.",
      },
    ]);
  dir.save("focus.json", [
    {
      deal: "deal",
      company: "fund",
      stage: "Proposal",
      checked: asOf,
      segment: "funds",
      evidence: "Synthetic catalog investment company.",
      offer: "Diligence pilot",
      next: "Confirm decision date",
      rationale: "The buyer requested a sample.",
    },
    ...(includeWin ? [win] : []),
  ]);
  dir.save("demo.json", { fictional: true });
  dir.save("input.json", input);
  dir.save("exclusions.json", {
    exclusions: [{ email: "kai@orchard.example" }],
  });
  for (const kind of ["team", "sales"] as const) {
    const team = kind === "team";
    const lists: Crm["lists"] = Object.fromEntries(
      (team
        ? [
            "agency_leads",
            "valuation_leads",
            "customer_success",
            "recoup_weekly_account_queue",
          ]
        : ["target_accounts", "warm_leads", "customers", "active_accounts"]
      ).map((x) => [x, []]),
    );
    const snapshot = {
      kind,
      workspace: "demo-" + kind,
      workspaceId: kind,
      lists,
      people: team
        ? [
            {
              id: "example",
              emails: ["test@demo.example"],
              name: "Lee Demo",
              unsubscribed: false,
            },
          ]
        : [],
      companies: team
        ? [
            {
              id: "one",
              name: "Moor Fund",
              domains: ["moor.example"],
              kind: "Customer",
              owner: true,
            },
          ]
        : [],
      personalExclusions: [],
      tasks: [],
      website: team
        ? [{ id: "note", person: "example", at: timed(2), type: "inquiry" }]
        : [],
      deals: team
        ? []
        : [
            {
              id: "deal",
              company: "fund",
              name: "Fictional brief",
              amount: 5000,
              currency: "USD",
              stage: "Proposal",
              created: date(10),
              people: [],
              assigned: true,
            },
            ...(includeWin
              ? [
                  {
                    id: win.deal,
                    company: win.company,
                    name: "Example Label",
                    amount: 1250,
                    currency: "USD",
                    stage: win.stage,
                    created: date(15),
                    people: [],
                    assigned: true,
                  },
                ]
              : []),
          ],
      totals: {
        companies: +team,
        people: +team,
        deals: team ? 0 : includeWin ? 2 : 1,
        lists: Object.fromEntries(Object.keys(lists).map((k) => [k, 0])),
      },
    };
    dir.save(kind + ".json", { at: timed(0), snapshot });
  }
}
