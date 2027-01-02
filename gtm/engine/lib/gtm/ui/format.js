import { report, pending } from "./state.js";
import { safe } from "./safe.js";
const num = (value) =>
  value == null ? "Unknown" : value.toLocaleString("en-US");
const percent = (v) => (v == null ? "Unknown" : (v * 100).toFixed(1) + "%");
const cash = (amount, currency, unit = 1) => {
  if (amount == null || !currency) return "Unknown";
  const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency });
  return fmt.format(
    amount /
      (unit === 100 ? 10 ** fmt.resolvedOptions().maximumFractionDigits : unit),
  );
};
const fee = (n, c) => cash(n, c, 100).replace(/\.00$/, "");
const rates = () =>
  report.signed.totals
    .map((r) => {
      const amount = (n) => fee(n, r.currency);
      const clients =
        r.clients + " active retainer" + (r.clients === 1 ? "" : "s");
      const cards = [
        stat("Services MRR", amount(r.mrr), clients, "Results", true),
        stat("Services ARR", amount(r.arr), "12 × current MRR", "Results"),
        stat(
          "Change in MRR",
          amount(r.netChange),
          "Since " + r.previous,
          "Results",
        ),
        stat(
          "Projects signed",
          amount(r.projectFees),
          "Month to date · recorded fees",
          "Results",
        ),
      ];
      return '<div class="stats rates">' + cards.join("") + "</div>";
    })
    .join("") ||
  '<p class="warnbox">Signed fees are unknown. Load executed agreements for reviewed wins to calculate MRR and ARR.</p>';
const chip = (txt, mode = "") =>
  `<span class="chip ${mode}">${safe(txt)}</span>`;
const sub = (text) => `<small>${safe(text)}</small>`;
const url = (href, txt) => {
  try {
    const u = new URL(href);
    if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
      return "";
    return `<a rel="noopener noreferrer" target="_blank" href="${safe(u.href)}">${safe(txt)} ↗</a>`;
  } catch {
    return "";
  }
};
const button = (text, action, id = "", cls = "") =>
  `<button class="${cls}" data-action="${action}" data-id="${safe(id)}">${safe(text)}</button>`;
const title = (a, b, c) =>
  `<span class="eyebrow">${safe(a)}</span><h1>${safe(b)}</h1><p class="muted">${safe(c)}</p>`;
const stat = (a, b, c, tab, accent = false) =>
  `<button class="stat ${accent ? "accent" : ""}" data-action="open" data-id="${tab}">${safe(a)}<strong>${safe(num(b))}</strong>${sub(c)}</button>`;
const box = (head, content, note = "") =>
  `<section class="box"><h2>${safe(head)}</h2>${note ? `<p class="muted">${safe(note)}</p>` : ""}${content}</section>`;
const table = (head, rows, empty = "No records in this view") =>
  rows.length
    ? `<div class="scroll" tabindex="0"><table><thead><tr>${head.map((h) => `<th scope="col">${safe(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
    : `<p class="muted">${safe(empty)}</p>`;
const review = (id) =>
  pending.get(id) ?? report.reviews.find((r) => r.id === id);
const state = (id) =>
  chip(
    review(id)?.state || "Review",
    review(id)?.state === "accepted" ? "ok" : review(id) ? "warn" : "",
  );

export {
  safe,
  chip,
  sub,
  button,
  url,
  box,
  title,
  state,
  table,
  num,
  cash,
  percent,
  fee,
  review,
  stat,
  rates,
};
