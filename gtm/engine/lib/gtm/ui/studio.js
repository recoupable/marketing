import * as format from "./format.js";
import { report, drafts } from "./state.js";
export function studio() {
  return (
    format.title(
      "Review queue",
      "Outreach and campaigns",
      "Source-linked conversations, short video scripts and tracked landing pages. Review the specific version and destination separately before launch.",
    ) +
    (report.posts
      ? format.box(
          "LinkedIn company receipts",
          format.table(
            ["Concept", "Account", "Result", "Source"],
            report.posts.items.map((post) => [
              format.safe(post.concept ?? "Unknown concept"),
              format.safe(post.company),
              format.safe(post.state),
              post.url
                ? format.url(post.url, "View post")
                : format.sub("No confirmed URL"),
            ]),
          ),
          "Checked " +
            report.posts.asOf +
            ". Provider acceptance and publication are separate steps.",
        )
      : "") +
    format.box(
      "Outreach",
      format.table(
        ["Account", "Recipient", "Reason", "Editorial status", "Draft"],
        drafts.map((message) => [
          format.safe(message.company),
          format.safe(message.person || "Research buyer") +
            format.sub(message.role),
          format.safe(message.service) + format.sub(message.checked),
          format.state(message.id) +
            format.sub(
              message.eligible ? "Eligible for separate approval" : "On hold",
            ),
          format.button("Open draft", "draft", message.id),
        ]),
        "No accounts with current evidence passed the drafting screen.",
      ),
    ) +
    `<div class="row between"><h2>Creative library</h2>${format.sub("15 seconds · 9 × 16 · original concepts")}</div>
 <div class="grid">${report.assets.map((concept) => `<article class="card"><div class="row">${format.chip(concept.audience)}${format.state(concept.id)}</div><h2>${format.safe(concept.headline)}</h2><p>${format.safe(concept.lesson)}</p>${format.sub(concept.path + " · " + concept.funnel)}${format.button("Review concept", "asset", concept.id)}</article>`).join("")}</div>`
  );
}
