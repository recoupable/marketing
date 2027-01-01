import * as format from "./format.js";
import { d, drafts } from "./state.js";
export function studio() {
  return (
    format.title(
      "Review queue",
      "Outreach and campaigns",
      "Source-linked conversations, short video scripts and tracked landing pages. Review the specific version and destination separately before launch.",
    ) +
    (d.posts
      ? format.box(
          "LinkedIn company receipts",
          format.table(
            ["Concept", "Account", "Result", "Source"],
            d.posts.items.map((p) => [
              format.safe(p.concept),
              format.safe(p.company),
              format.safe(p.state),
              p.url
                ? format.url(p.url, "View post")
                : format.sub("No confirmed URL"),
            ]),
          ),
          "Checked " +
            d.posts.asOf +
            ". Provider acceptance and publication are separate steps.",
        )
      : "") +
    format.box(
      "Outreach",
      format.table(
        ["Account", "Recipient", "Reason", "Editorial status", "Draft"],
        drafts.map((r) => [
          format.safe(r.company),
          format.safe(r.person || "Research buyer") + format.sub(r.role),
          format.safe(r.service) + format.sub(r.checked),
          format.state(r.id) +
            format.sub(
              r.eligible ? "Eligible for separate approval" : "On hold",
            ),
          format.button("Open draft", "draft", r.id),
        ]),
        "No accounts with current evidence passed the drafting screen.",
      ),
    ) +
    `<div class="row between"><h2>Creative library</h2>${format.sub("15 seconds · 9 × 16 · original concepts")}</div>
 <div class="grid">${d.assets.map((a) => `<article class="card"><div class="row">${format.chip(a.audience)}${format.state(a.id)}</div><h2>${format.safe(a.headline)}</h2><p>${format.safe(a.lesson)}</p>${format.sub(a.path + " · " + a.funnel)}${format.button("Review concept", "asset", a.id)}</article>`).join("")}</div>`
  );
}
