import { safe, title, button } from "./format.js";
import { accounts, ui } from "./state.js";
const options = (obj, selected) =>
  Object.entries(obj)
    .map(
      ([v, title]) =>
        `<option value="${safe(v)}" ${v === selected ? "selected" : ""}>${safe(title)}</option>`,
    )
    .join("");
function market() {
  const lanes = {
    all: "All segments",
    ...Object.fromEntries(
      [...new Set(accounts.map((a) => a.segment))]
        .sort()
        .map((k) => [k, k[0].toUpperCase() + k.slice(1)]),
    ),
  };
  return (
    title(
      "Account research",
      "Fit and recent evidence",
      "Each row represents a domain. Related labels, funds and overlapping identities can share a buyer.",
    ) +
    `<div class="controls"><input id="query" type="search" placeholder="Search companies, roles, people or facts" aria-label="Search accounts" value="${safe(ui.filters.q)}"><select id="lane" aria-label="Segment">${options(lanes, ui.filters.lane)}</select><select id="mode" aria-label="Work needed">${options({ all: "All accounts", signal: "Current signals", ready: "Ready for contact review", held: "Held or protected", warm: "Relationship research", stale: "Refresh evidence", missing: "Find a buyer", open: "Unrestricted research" }, ui.filters.mode)}</select><select id="order" aria-label="Sort by">${options({ priority: "Priority", fit: "Best fit", heat: "Strongest signal", name: "Company name" }, ui.filters.order)}</select>${button("Reset", "reset")}</div><div id="map"></div>`
  );
}
export { market };
export { chart } from "./scatter.js";
