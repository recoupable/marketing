import {
  $,
  health,
  asOf,
  ui,
  accounts,
  sales,
  report,
  drafts,
} from "./state.js";
import { views, goto } from "./navigation.js";
import { button, box, chip, safe, url, sub } from "./format.js";
import { download, recordReview } from "./review.js";
import { close, dialog } from "./dialog.js";
import { search } from "./search.js";
import { accountButton, showDeal } from "./sales.js";
import { inspectNews } from "./news.js";
import { account } from "./account.js";
import { copyblock, draft, asset } from "./studioDetail.js";
import { showList } from "./audiences.js";
$("nav").innerHTML = Object.keys(views)
  .map((v) => button(v, "open", v))
  .join("");
$("health").textContent =
  (health.demo ? "Fictional demo" : "Local snapshot") + " · " + asOf + " UTC";
$("export").onclick = download;
$("close").onclick = close;
document.addEventListener("input", (event) => {
  const field = event.target.id;
  if (["query", "lane", "mode", "order"].includes(field)) {
    ui.filters[field === "query" ? "q" : field] = event.target.value;
    ui.page = 0;
    search();
  }
});
document.addEventListener("click", (event) => {
  const control = event.target.closest("[data-action]");
  if (!control) return;
  const { action, id } = control.dataset;
  if (action === "open") return goto(id, id === "Accounts" ? "all" : undefined);
  if (action === "reset") return goto("Accounts", "all");
  if (action === "next" || action === "back") {
    ui.page += action === "next" ? 1 : -1;
    search();
    $("map").scrollIntoView();
    return;
  }
  if (action === "cluster") {
    const selectedAccount = accounts.find((x) => x.id === id);
    return dialog(
      box(
        "Accounts at this point",
        ui.filtered
          .filter(
            (x) =>
              x.fit === selectedAccount.fit && x.heat === selectedAccount.heat,
          )
          .map(
            (company) =>
              `<div class="event">${accountButton(company)}${chip(company.action)}</div>`,
          )
          .join(""),
      ),
    );
  }
  if (action === "deal") return showDeal(sales.find((x) => x.id === id));
  if (action === "news")
    return inspectNews(report.news.items.find((x) => x.id === id));
  if (action === "account")
    return account(
      accounts.find((selectedAccount) => selectedAccount.id === id),
    );
  if (action === "inquiry") {
    const inquiry = report.inbox.queue.find((x) => x.id === id);
    return dialog(
      box(
        "Check the original request",
        `<p>${safe(inquiry.reason)}</p>${url(inquiry.link, "Open person in CRM")}${sub(inquiry.at + " · " + inquiry.disposition + " · " + inquiry.assigned)}`,
      ) +
        (inquiry.reply
          ? copyblock(
              "Possible reply after checking correspondence",
              inquiry.reply,
            )
          : ""),
    );
  }
  if (action === "draft") return draft(drafts.find((x) => x.id === id));
  if (action === "asset") return asset(report.assets.find((x) => x.id === id));
  if (action === "list") return showList(id);
  if (action === "review" && ui.detail) return recordReview(id);
});
import { openTab } from "./openTab.js";
window.addEventListener("hashchange", openTab);
openTab();
