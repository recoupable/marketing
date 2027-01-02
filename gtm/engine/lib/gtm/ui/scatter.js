import { safe } from "./safe.js";
// Label the actual fit range. Leave space for overlapping scores without moving any marker off its value.
export function chart(rows) {
  if (!rows.length) return "<p>No matching companies.</p>";
  const narrow = window.innerWidth < 560;
  const width = narrow ? 340 : 660,
    left = narrow ? 34 : 46,
    range = width - left - 24;
  const minimum =
    20 * Math.floor(Math.max(0, Math.min(...rows.map((r) => r.fit)) - 5) / 20);
  const maximum = Math.max(
    20,
    10 * Math.ceil(Math.max(...rows.map((r) => r.heat)) / 10),
  );
  const x = (fit) => left + ((fit - minimum) * range) / (100 - minimum);
  const y = (heat) => 224 - (194 * heat) / maximum;
  const groups = new Map();
  for (const company of rows) {
    const k = company.fit + "/" + company.heat;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(company);
  }
  const circles = [...groups.values()]
    .sort((a, b) => b.length - a.length)
    .map((group) => {
      const company = group[0];
      const name =
        group.length > 1 ? group.length + " companies" : company.name;
      const title = safe(
        name + " · Fit " + company.fit + " · Signal " + company.heat,
      );
      const status = group.every((c) => c.hold || c.suppressed)
        ? "dim"
        : company.heat
          ? "active"
          : "";
      const radius =
        (narrow ? 0.78 : 1) * (5 + Math.min(11, 2 * Math.log2(group.length)));
      return `<circle cx="${x(company.fit)}" cy="${y(company.heat)}" r="${radius}" class="${status}" tabindex="0" role="button" aria-label="${title}" data-action="${group.length === 1 ? "account" : "cluster"}" data-id="${safe(company.id)}"><title>${title}</title></circle>`;
    })
    .join("");
  const lines = [0, maximum / 2, maximum]
    .map(
      (mark) =>
        `<path d="M${left} ${y(mark)} H${width - 24}" stroke="#dbe3dd" fill="none"/><text x="4" y="${y(mark) + 4}">${mark}</text>`,
    )
    .join("");
  const labels = [0, 1, 2, 3, 4]
    .map((i) => minimum + (i * (100 - minimum)) / 4)
    .map(
      (mark) =>
        `<text text-anchor="middle" x="${x(mark)}" y="251">${mark}</text>`,
    )
    .join("");
  return `<svg role="group" aria-label="Company fit and signal points. Select a point or use the company list." viewBox="0 0 ${width} 278"><text x="4" y="12">Signal</text>${lines}${labels}<text text-anchor="middle" x="${width / 2}" y="272">Company fit</text>${circles}</svg>`;
}
document.addEventListener("keydown", (event) => {
  const item = event.target.closest?.("circle[data-id]");
  if (item && ["Enter", " "].includes(event.key)) {
    event.preventDefault();
    item.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  }
});
