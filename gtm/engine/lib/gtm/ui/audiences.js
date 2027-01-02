import { report } from "./state.js";
import {
  title,
  box,
  chip,
  state,
  button,
  table,
  safe,
  url,
  num,
  sub,
} from "./format.js";
import { dialog } from "./dialog.js";
import { editor } from "./editor.js";
function audiences() {
  const lists = report.lists;
  return (
    title(
      "Account-based marketing",
      "Audience checks",
      "Only music rightsholders and funds qualify. A company match gives no permission to use personal contact data.",
    ) +
    box(
      "Company targeting",
      `<div class="controls">${chip(lists.selected.length + " current companies")}${state("company-list")}${button("Review exact list", "list", "company-list")}</div>` +
        table(
          ["Company", "Domain", "Market", "Source"],
          lists.selected.map((x) => [
            safe(x.name),
            safe(x.domain),
            safe(x.segment),
            url(x.source, x.checked),
          ]),
          "No companies have cleared review.",
        ),
      "Layer executive and finance roles on top of this list. Check live reach and exclusions in the ad account.",
    ) +
    box(
      "Personalized audiences",
      table(
        ["Destination", "Eligible work addresses", "Editorial status", "Check"],
        lists.matches.map((x) => [
          safe(x.channel),
          num(x.count),
          state("match-" + x.channel),
          x.count
            ? button("Review", "list", "match-" + x.channel)
            : "No export",
        ]),
      ),
      "Only current first-party, platform-specific permission can enable contact matching. Verified, enriched or published details alone never qualify.",
    ) +
    box(
      "Hold and refresh",
      table(
        ["Company", "Domain", "Reason"],
        lists.companies
          .filter((company) => !company.eligible)
          .map((company) => [
            url(company.source, company.name),
            safe(company.domain),
            safe(company.reasons.join(" · ")),
          ]),
      ),
    )
  );
}
function showList(id) {
  const lists = report.lists,
    m = lists.matches.find((x) => "match-" + x.channel === id);
  if (m)
    return dialog(
      box(
        "Match review",
        sub(
          m.count +
            " permitted recipients for " +
            m.channel +
            ". Review the exact protected list privately in the CLI before upload.",
        ),
      ) + editor(id, m.version),
    );
  return dialog(
    box(
      "Company selection",
      table(
        ["Company", "Domain", "Source"],
        lists.selected.map((company) => [
          safe(company.name),
          safe(company.domain),
          url(company.source, company.checked),
        ]),
      ),
    ) + (lists.selected.length ? editor(id, lists.companyVersion) : ""),
  );
}

export { audiences, showList };
