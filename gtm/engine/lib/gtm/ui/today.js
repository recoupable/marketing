import { accounts, asOf, h, n, d } from "./state.js";
import {
  title,
  rates,
  stat,
  box,
  button,
  sub,
  safe,
  chip,
  url,
} from "./format.js";
import { dealTable, sortedSales, accountButton } from "./sales.js";
import { queueTable } from "./inquiries.js";
function today() {
  const focus = accounts
    .filter((a) => !a.suppressed && !a.hold && a.heat > 0)
    .slice(0, 5);
  return (
    title(
      "Private · " + asOf + " UTC",
      "Music rights and funds",
      "Signed services revenue comes first. Review the strongest buyer request, then check new signals and permissions.",
    ) +
    (!h.crmCurrent
      ? '<div class="warnbox">Both current CRM snapshots and the private exclusion file are required before activation.</div>'
      : "") +
    rates() +
    `<div class="stats">${stat("Deal follow-up", n.needsNextStep, "Of " + n.sales + " open deals", "Pipeline")}${stat("Inbox review", n.triage, "Check original requests", "Inbox")}${stat("Current signals", n.signal, "Of " + n.domains + " domains", "Accounts")}${stat("Outreach drafts", n.drafts, n.eligible + " eligible for review", "Studio")}${stat("Creative", n.creative, "Private concepts", "Studio")}</div>` +
    box(
      "Review these deals first",
      dealTable(sortedSales.slice(0, 4)) +
        `<div class="row controls">${button("All pipeline work", "open", "Pipeline")}${sub("Open a deal for its source, service offer and next action.")}</div>`,
    ) +
    `<div class="columns"><div>${box("Requests to check", queueTable(d.inbox.queue.filter((x) => x.needsReview).slice(0, 4)))}</div>
 <div>${box("Reasons to investigate", focus.map((a) => `<div class="event">${accountButton(a)}<p>${safe(a.signal.fact)}</p>${chip(a.action)} ${url(a.signal.source, "Source")}</div>`).join("") || sub("No recent signals with a resolved account."), "These events help prioritize research. They do not establish demand.")}</div></div>` +
    box(
      "Before distribution",
      `<p>${n.held} accounts need identity or relationship checks. ${n.checkOwner} more need an account owner review. ${n.companies} music companies pass the company screen. ${n.eligible} email drafts pass the sender, address and permission checks.</p><div class="row">${button("Review eligibility", "open", "Audiences")}${button("View data quality", "open", "Sources")}</div>`,
    )
  );
}

export { today };
