import { today } from "./today.js";
import { market } from "./market.js";
import { news } from "./news.js";
import { inbox } from "./inquiries.js";
import { pipeline } from "./pipeline.js";
import { studio } from "./studio.js";
import { audiences } from "./audiences.js";
import { results } from "./results.js";
import { sources } from "./sources.js";
import { ui, $ } from "./state.js";
import { search } from "./search.js";
const views = {
  Today: today,
  Accounts: market,
  News: news,
  Inbox: inbox,
  Pipeline: pipeline,
  Studio: studio,
  Audiences: audiences,
  Results: results,
  Sources: sources,
};
const nav = (tab) => {
  if (ui.current !== tab) $("notice").textContent = "";
  ui.current = tab;
  document.querySelectorAll("nav button").forEach((control) => {
    if (control.dataset.id === tab)
      control.setAttribute("aria-current", "page");
    else control.removeAttribute("aria-current");
  });
  $("main").innerHTML = views[tab]();
  if (tab === "Accounts") search();
  window.scrollTo(0, 0);
};
const goto = (tab, mode) => {
  if (tab === "Accounts" && mode)
    ui.filters = { q: "", mode, lane: "all", order: "priority" };
  ui.page = 0;
  if (location.hash !== "#" + tab) history.pushState(null, "", "#" + tab);
  nav(tab);
};

export { views, goto, nav };
