const $ = (id) => document.getElementById(id),
  report = JSON.parse($("data").textContent),
  { counts: counts, health: health, asOf } = report;
const drafts = report.drafts,
  accounts = report.map.accounts;
const sales = report.book.flatMap((workspace) => workspace.deals),
  agency = report.book.flatMap((workspace) => workspace.agency),
  weekly = report.book.flatMap((workspace) => workspace.weekly);
const pending = new Map();
const ui = {
  current: "Today",
  detail: null,
  reviewer: "",
  page: 0,
  filtered: [],
  filters: { q: "", lane: "all", mode: "all", order: "priority" },
};

export {
  drafts,
  report,
  ui,
  pending,
  counts,
  accounts,
  $,
  agency,
  weekly,
  sales,
  asOf,
  health,
};
