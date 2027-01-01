import { d, accounts } from "./state.js";
import {
  title,
  table,
  safe,
  sub,
  url,
  state,
  button,
  chip,
  stat,
  box,
} from "./format.js";
import { accountButton } from "./sales.js";
import { dialog } from "./dialog.js";
import { editor } from "./editor.js";
function news() {
  const s = d.news;
  if (!s)
    return title(
      "Discovery",
      "News review",
      "Load public sources with the press refresh. Each claim requires review before scoring.",
    );
  const rows = s.items.filter((i) => i.inScope);
  const unresolved = s.items.filter((i) => !i.inScope);
  const newsRows = (items) =>
    table(
      ["Published", "Publisher and headline", "Company match", "Decision"],
      items.map((item) => [
        safe(item.at) + sub(item.kind),
        url(item.source, item.headline) + sub(item.publisher),
        item.domains.length
          ? item.domains
              .map((x) => {
                const a = accounts.find((r) => r.domain === x);
                return a ? accountButton(a) : safe(x);
              })
              .join("<br>")
          : "Identify company and domain",
        item.inScope
          ? state(item.id) + " " + button("Check", "news", item.id)
          : chip("Research", "warn"),
      ]),
    );
  return (
    title(
      "Monitoring · " + s.asOf,
      "News to check",
      "Open the primary evidence. Confirm who acted, the date and what actually changed. A headline can refer to a former employer or a different company.",
    ) +
    `<div class="stats">${stat("Articles scanned", s.scanned, s.publishers + " public feeds", "News")}${stat("Possible events", s.items.length, "Headline filters", "News")}${stat("One candidate", rows.length, "Needs confirmation", "News")}${stat("No unique match", unresolved.length, "Research first", "News")}</div>` +
    box(
      "Potential account signals",
      newsRows(rows),
      "Confirm a fact in your own words. Approval affects research only. A material source change reopens the review.",
    ) +
    box(
      "Discovery",
      newsRows(unresolved),
      "Investigate new companies here before assigning a domain. Review holding companies and aliases separately.",
    )
  );
}
function inspectNews(item) {
  const a = accounts.find((r) => r.domain === item.domains[0]);
  dialog(
    `<span class="eyebrow">${safe(item.publisher)} · ${safe(item.at)}</span><h2>${safe(item.headline)}</h2>
 <p>${url(item.source, "Read source")}</p>` +
      box(
        "Check attribution",
        `<p>${safe(a?.name)} · ${safe(item.domains[0])}</p><p>${safe(a?.fact)}</p>${sub(a?.action)}${a?.evidence.map((e) => sub(e.at + " · " + e.fact)).join("") || ""}`,
        "Check for duplicate coverage, rumors, former employers and the difference between an announced transaction and a completed one.",
      ) +
      editor(item.id, item.version, true),
  );
}

export { news, inspectNews };
