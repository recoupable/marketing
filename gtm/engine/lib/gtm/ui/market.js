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
function chart(rows) {
  const max = Math.min(
    100,
    Math.max(20, Math.ceil(Math.max(...rows.map((a) => a.heat), 0) / 10) * 10),
  );
  const groups = new Map();
  for (const a of rows) {
    const k = a.fit + "/" + a.heat;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(a);
  }
  const points = [...groups.values()]
    .sort((a, b) => b.length - a.length)
    .map((g) => {
      const a = g[0],
        x = 46 + a.fit * 5.86,
        y = 224 - (a.heat * 194) / max;
      const t =
        g.length > 1
          ? g.length + " accounts at " + a.fit + " fit, " + a.heat + " signal"
          : a.name + " · " + a.fit + " fit, " + a.heat + " signal";
      return `<circle cx="${x}" cy="${y}" r="${5 + Math.min(11, 2 * Math.log2(g.length))}" class="${g.every((x) => x.hold || x.suppressed) ? "dim" : a.heat ? "active" : ""}" data-action="${g.length === 1 ? "account" : "cluster"}" data-id="${a.id}"><title>${safe(t)}</title></circle>`;
    })
    .join("");
  return `<svg role="img" aria-label="Account fit from zero to one hundred against current signal points. Points also appear in the table." viewBox="0 0 660 272"><text x="8" y="12">Signal</text>${[0, 0.5, 1].map((i) => `<path d="M46 ${224 - 194 * i} H633" stroke="#dbe3dd" fill="none"/><text x="8" y="${228 - 194 * i}">${i * max}</text>`).join("")}${[0, 25, 50, 75, 100].map((i) => `<text text-anchor="middle" x="${46 + i * 5.86}" y="250">${i}</text>`).join("")}<text text-anchor="middle" x="333" y="270">Company fit</text>${points}</svg>`;
}

export { market, chart };
