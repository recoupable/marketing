import { chart } from "./scatter.js";
import { companyList } from "./tamList.js";
const get = (id) => document.getElementById(id);
const { companies, asOf } = JSON.parse(get("data").textContent);
get("asof").textContent =
  "Graphed TAM Map · Private snapshot · " + asOf + " UTC";
let page = 0,
  point,
  size = 15;
const score = (row) => row.fit + "/" + row.heat;
function draw() {
  const text = get("query").value.trim().toLowerCase();
  const segment = get("segment").value,
    mode = get("evidence").value;
  const group = companies.filter(
    (row) =>
      (!segment || row.segment === segment) &&
      (!mode || (mode === "signal" ? row.heat > 0 : row.heat === 0)) &&
      [row.name, row.domain, ...row.signals.map((signal) => signal.fact)]
        .join(" ")
        .toLowerCase()
        .includes(text),
  );
  const matches = point ? group.filter((r) => score(r) === point) : group;
  const count = matches.length,
    offset = page * size;
  const stats = [
    [count, "Companies"],
    [matches.filter((r) => r.heat > 0).length, "With signals"],
    [
      matches.filter((r) => r.segment === "rightsholders").length,
      "Rightsholders",
    ],
    [matches.filter((r) => r.segment === "funds").length, "Funds"],
  ];
  get("summary").innerHTML = stats
    .map(
      ([value, title]) =>
        `<div><strong>${value}</strong><small>${title}</small></div>`,
    )
    .join("");
  get("graph").innerHTML = chart(group);
  for (const dot of get("graph").querySelectorAll("circle")) {
    const row = group.find((r) => r.id === dot.dataset.id);
    if (point && score(row) !== point) dot.style.opacity = ".25";
  }
  get("list").innerHTML = companyList(matches.slice(offset, offset + size));
  get("clear").hidden = !point;
  if (point)
    get("clear").textContent =
      "Fit " +
      point.split("/")[0] +
      " · signal " +
      point.split("/")[1] +
      " · Clear";
  get("range").textContent = count
    ? `${offset + 1}–${Math.min(count, offset + size)} of ${count}`
    : "0 companies";
  get("prev").disabled = !page;
  get("next").disabled = offset + size >= count;
}
function filter() {
  point = null;
  page = 0;
  draw();
}
for (const id of ["query", "segment", "evidence"])
  get(id).addEventListener("input", filter);
get("reset").onclick = () => {
  for (const id of ["query", "segment", "evidence"]) get(id).value = "";
  filter();
};
get("graph").onclick = (e) => {
  const row = companies.find(
    (r) => r.id === e.target.closest("circle")?.dataset.id,
  );
  if (!row) return;
  point = score(row) === point ? null : score(row);
  page = 0;
  draw();
  if (point) get("clear").focus({ preventScroll: true });
};
get("clear").onclick = filter;
for (const id of ["next", "prev"])
  get(id).onclick = () => {
    page += id === "next" ? 1 : -1;
    draw();
    get("list").scrollIntoView({ block: "start" });
  };
draw();
