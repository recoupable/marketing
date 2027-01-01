import type { Store } from "../storage.ts";
import { demoSalesCompanies } from "./salesCompanies.ts";
import type { Crm } from "../attio.ts";
export function demoCrm(
  dir: Store,
  date: (days: number) => string,
  timed: (days: number) => string,
  win: { deal: string; company: string; stage: string },
  includeWin: boolean,
) {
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
      members: ["4552373c-155a-4eb7-9340-e5a31303c197"],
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
        : demoSalesCompanies(win.company, includeWin),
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
        companies: team || !includeWin ? 1 : 2,
        people: +team,
        deals: team ? 0 : includeWin ? 2 : 1,
        lists: Object.fromEntries(Object.keys(lists).map((k) => [k, 0])),
      },
    };
    dir.save(kind + ".json", { at: timed(0), snapshot });
  }
}
