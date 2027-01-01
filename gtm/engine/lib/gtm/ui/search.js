import { ui, accounts, $ } from "./state.js";
import { box, sub, stat, table, safe, num, chip, button } from "./format.js";
import { chart } from "./market.js";
import { accountButton } from "./sales.js";

function search() {
  const query = ui.filters.q.trim().toLowerCase();
  ui.filtered = accounts.filter(
    (company) =>
      (ui.filters.lane === "all" || ui.filters.lane === company.segment) &&
      {
        all: true,
        signal: company.heat > 0,
        ready: company.ready,
        held: company.suppressed || company.hold,
        warm: company.warm.length > 0,
        stale: company.flags.includes("Refresh company evidence"),
        missing: !company.buyer,
        open: !company.suppressed && !company.hold,
      }[ui.filters.mode] &&
      [
        company.name,
        company.domain,
        company.fact,
        company.signal?.fact,
        company.action,
        ...company.buyers.flatMap((b) => [b.name, b.title]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query),
  );
  if (ui.filters.order !== "priority")
    ui.filtered.sort((company, b) =>
      ui.filters.order === "name"
        ? company.name.localeCompare(b.name)
        : b[ui.filters.order] - company[ui.filters.order],
    );
  const slice = ui.filtered.slice(ui.page * 30, ui.page * 30 + 30);
  $("map").innerHTML =
    `<div class="columns"><div>${box("Fit and signal", chart(ui.filtered) + sub("Larger points group accounts. Blue indicates a current signal. Grey groups are fully held."))}</div><div><div class="stats">${stat("Domains", ui.filtered.length, "In this selection", "Accounts")}${stat("Ready", ui.filtered.filter((company) => company.ready).length, "For contact review", "Accounts")}${stat("Held", ui.filtered.filter((company) => company.suppressed || company.hold).length, "Owner or identity", "Accounts")}${stat("Buyer role", ui.filtered.filter((company) => company.buyer).length, "Recently verified", "Accounts")}</div>${sub("Rank uses 55% fit and 45% signal. Signal weight halves every 30 days. Holds take precedence over scores.")}</div></div>` +
    table(
      ["Company", "Segment", "Fit", "Signal", "Rank", "Next action"],
      slice.map((company) => [
        accountButton(company),
        safe(company.segment) + sub(company.country),
        num(company.fit),
        num(company.heat) + sub(company.signal?.kind),
        num(company.rank),
        chip(
          company.action,
          company.suppressed || company.hold
            ? "warn"
            : company.ready
              ? "ok"
              : "",
        ) + sub(company.buyer?.name),
      ]),
    ) +
    `<div class="row controls">${ui.page > 0 ? button("Previous", "back") : ""}${sub(ui.filtered.length ? ui.page * 30 + 1 + "–" + (ui.page * 30 + slice.length) + " of " + ui.filtered.length : "No matching companies")}${ui.filtered.length > (ui.page + 1) * 30 ? button("Next", "next") : ""}</div>`;
}

export { search };
