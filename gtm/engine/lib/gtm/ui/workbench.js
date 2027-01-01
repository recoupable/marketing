import { $, h, asOf, ui, accounts, sales, d, drafts } from "./state.js";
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
  (h.demo ? "Fictional demo" : "Local snapshot") + " · " + asOf + " UTC";
$("export").onclick = download;
$("close").onclick = close;
document.addEventListener("input", (e) => {
  const k = e.target.id;
  if (["query", "lane", "mode", "order"].includes(k)) {
    ui.filters[k === "query" ? "q" : k] = e.target.value;
    ui.page = 0;
    search();
  }
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const { action, id } = b.dataset;
  if (action === "open") return goto(id, id === "Accounts" ? "all" : undefined);
  if (action === "reset") return goto("Accounts", "all");
  if (action === "next" || action === "back") {
    ui.page += action === "next" ? 1 : -1;
    search();
    $("map").scrollIntoView();
    return;
  }
  if (action === "cluster") {
    const a = accounts.find((x) => x.id === id);
    return dialog(
      box(
        "Accounts at this point",
        ui.filtered
          .filter((x) => x.fit === a.fit && x.heat === a.heat)
          .map(
            (r) =>
              `<div class="event">${accountButton(r)}${chip(r.action)}</div>`,
          )
          .join(""),
      ),
    );
  }
  if (action === "deal") return showDeal(sales.find((x) => x.id === id));
  if (action === "news")
    return inspectNews(d.news.items.find((x) => x.id === id));
  if (action === "account") return account(accounts.find((a) => a.id === id));
  if (action === "inquiry") {
    const r = d.inbox.queue.find((x) => x.id === id);
    return dialog(
      box(
        "Check the original request",
        `<p>${safe(r.reason)}</p>${url(r.link, "Open person in CRM")}${sub(r.at + " · " + r.disposition + " · " + r.assigned)}`,
      ) +
        (r.reply
          ? copyblock("Possible reply after checking correspondence", r.reply)
          : ""),
    );
  }
  if (action === "draft") return draft(drafts.find((x) => x.id === id));
  if (action === "asset") return asset(d.assets.find((x) => x.id === id));
  if (action === "list") return showList(id);
  if (action === "review" && ui.detail) return recordReview(id);
});
function openTab() {
  const name = location.hash.slice(1);
  goto(Object.hasOwn(views, name) ? name : "Today");
}
window.addEventListener("hashchange", openTab);
openTab();
