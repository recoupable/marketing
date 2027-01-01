import { ui, accounts, $ } from "./state.js";
import { box, sub, stat, table, safe, num, chip, button } from "./format.js";
import { chart } from "./market.js";
import { accountButton } from "./sales.js";

function search() {
  const q = ui.filters.q.trim().toLowerCase();
  ui.filtered = accounts.filter(
    (a) =>
      (ui.filters.lane === "all" || ui.filters.lane === a.segment) &&
      {
        all: true,
        signal: a.heat > 0,
        ready: a.ready,
        held: a.suppressed || a.hold,
        warm: a.warm.length > 0,
        stale: a.flags.includes("Refresh company evidence"),
        missing: !a.buyer,
        open: !a.suppressed && !a.hold,
      }[ui.filters.mode] &&
      [
        a.name,
        a.domain,
        a.fact,
        a.signal?.fact,
        a.action,
        ...a.buyers.flatMap((b) => [b.name, b.title]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  if (ui.filters.order !== "priority")
    ui.filtered.sort((a, b) =>
      ui.filters.order === "name"
        ? a.name.localeCompare(b.name)
        : b[ui.filters.order] - a[ui.filters.order],
    );
  const slice = ui.filtered.slice(ui.page * 30, ui.page * 30 + 30);
  $("map").innerHTML =
    `<div class="columns"><div>${box("Fit and signal", chart(ui.filtered) + sub("Larger points group accounts. Blue indicates a current signal. Grey groups are fully held."))}</div><div><div class="stats">${stat("Domains", ui.filtered.length, "In this selection", "Accounts")}${stat("Ready", ui.filtered.filter((a) => a.ready).length, "For contact review", "Accounts")}${stat("Held", ui.filtered.filter((a) => a.suppressed || a.hold).length, "Owner or identity", "Accounts")}${stat("Buyer role", ui.filtered.filter((a) => a.buyer).length, "Recently verified", "Accounts")}</div>${sub("Rank uses 55% fit and 45% signal. Signal weight halves every 30 days. Holds take precedence over scores.")}</div></div>` +
    table(
      ["Company", "Segment", "Fit", "Signal", "Rank", "Next action"],
      slice.map((a) => [
        accountButton(a),
        safe(a.segment) + sub(a.country),
        num(a.fit),
        num(a.heat) + sub(a.signal?.kind),
        num(a.rank),
        chip(a.action, a.suppressed || a.hold ? "warn" : a.ready ? "ok" : "") +
          sub(a.buyer?.name),
      ]),
    ) +
    `<div class="row controls">${ui.page > 0 ? button("Previous", "back") : ""}${sub(ui.filtered.length ? ui.page * 30 + 1 + "–" + (ui.page * 30 + slice.length) + " of " + ui.filtered.length : "No matching companies")}${ui.filtered.length > (ui.page + 1) * 30 ? button("Next", "next") : ""}</div>`;
}

export { search };
