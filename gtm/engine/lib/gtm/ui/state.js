const $ = (id) => document.getElementById(id),
  d = JSON.parse($("data").textContent),
  { counts: n, health: h, asOf } = d;
const drafts = d.drafts,
  accounts = d.map.accounts;
const sales = d.book.flatMap((b) => b.deals),
  agency = d.book.flatMap((b) => b.agency),
  weekly = d.book.flatMap((b) => b.weekly);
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
  d,
  ui,
  pending,
  n,
  accounts,
  $,
  agency,
  weekly,
  sales,
  asOf,
  h,
};
