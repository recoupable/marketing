import { safe } from "./safe.js";
function evidence(signal) {
  return `<p>${safe(signal.fact)} <a rel="noreferrer" target="_blank" href="${safe(signal.source)}">${safe(signal.at)} · ${safe(signal.kind)} · +${signal.points} ↗</a></p>`;
}
export function companyList(rows) {
  if (!rows.length)
    return "<p>No matching companies. Change a filter or reset the view.</p>";
  return rows
    .map(
      (row) => `<article class="company">
 <div class="order">#${row.rank}</div>
 <div><a class="business" href="workbench.html#Accounts/${safe(row.id)}">${safe(row.name)} ↗</a>
 <small>${safe(row.domain)} · ${row.segment === "funds" ? "Fund" : "Rightsholder"}</small>
 <small>Fit ${row.fit} · Signal ${row.heat} · Priority ${row.priority}</small></div>
 <div>${row.signals.length ? row.signals.map(evidence).join("") : "<small>Look for a dated company event before choosing an offer.</small>"}</div>
 </article>`,
    )
    .join("");
}
