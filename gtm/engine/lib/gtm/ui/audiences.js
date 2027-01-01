import { d } from "./state.js";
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
  const l = d.lists;
  return (
    title(
      "Account-based marketing",
      "Audience checks",
      "Only music rightsholders and funds qualify. A company match gives no permission to use personal contact data.",
    ) +
    box(
      "Company targeting",
      `<div class="controls">${chip(l.selected.length + " current companies")}${state("company-list")}${button("Review exact list", "list", "company-list")}</div>` +
        table(
          ["Company", "Domain", "Market", "Source"],
          l.selected.map((x) => [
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
        l.matches.map((x) => [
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
        l.companies
          .filter((c) => !c.eligible)
          .map((c) => [
            url(c.source, c.name),
            safe(c.domain),
            safe(c.reasons.join(" · ")),
          ]),
      ),
    )
  );
}
function showList(id) {
  const l = d.lists,
    m = l.matches.find((x) => "match-" + x.channel === id);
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
        l.selected.map((c) => [
          safe(c.name),
          safe(c.domain),
          url(c.source, c.checked),
        ]),
      ),
    ) + (l.selected.length ? editor(id, l.companyVersion) : ""),
  );
}

export { audiences, showList };
