// Keep the two workspaces' IDs distinct even when they refer to the same business.
export function demoSalesCompanies(label: string, includeWin: boolean) {
  const fund = {
    id: "fund",
    name: "Moor Fund",
    domains: ["moor.example"],
    owner: true,
  };
  const company = {
    id: label,
    name: "Example Label",
    domains: [],
    owner: true,
  };
  return includeWin ? [fund, company] : [fund];
}
