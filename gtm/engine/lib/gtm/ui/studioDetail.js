import * as format from "./format.js";
import { report } from "./state.js";
import { dialog } from "./dialog.js";
import { editor } from "./editor.js";
const copyblock = (title, text) =>
  format.box(title, `<div class="copy">${format.safe(text)}</div>`);
function draft(message) {
  dialog(
    `<span class="eyebrow">Private draft · ${format.safe(message.domain)}</span><h2>${format.safe(message.subject)}</h2>` +
      format.box(
        message.service,
        `<p>${format.safe(message.scope)}</p><a href="example-${format.safe(message.angle)}.html" target="_blank" rel="noopener noreferrer">Open printable example ↗</a>`,
      ) +
      format.box(
        "Evidence and delivery",
        `<p>${format.url(message.source, message.company + " · " + message.checked)}</p><p>${format.safe(message.fact)}</p><p>${message.roleSource ? format.url(message.roleSource, message.role + " · " + message.roleChecked) : ""}</p>${format.sub("From " + (message.sender || "unconfirmed"))}${format.sub("To " + (message.person || "unidentified") + " · " + (message.recipient || "no cleared address"))}${message.eligible ? format.chip("Needs separate delivery approval") : `<div class="warnbox">${format.safe([message.reason, ...message.unknowns].join(" · "))}</div>`}`,
      ) +
      copyblock("First message", message.first) +
      copyblock("Follow-up after a reply check", message.second) +
      copyblock("Call opener", message.call) +
      editor(message.id, message.version),
  );
}
function asset(concept) {
  const media = report.media?.find(
    (x) => x.id === concept.id && x.version === concept.version,
  );
  dialog(
    `<span class="eyebrow">${format.safe(concept.audience)} · ${format.safe(concept.campaign)}</span><h2>${format.safe(concept.headline)}</h2>
 ${media ? `<video controls playsinline preload="none" poster="${format.safe(concept.id)}.png" src="${format.safe(concept.id)}.mp4"></video>` : ""}` +
      format.box(
        "Timed script",
        concept.script
          .map(
            (s) =>
              `<div class="event">${format.chip(s.at + " s")} ${format.safe(s.line)}</div>`,
          )
          .join("") +
          format.sub("Illustrative workflow · " + concept.steps.join(" → ")),
      ) +
      copyblock("Organic post", concept.post) +
      format.box(
        "Campaign destinations",
        Object.entries(concept.urls)
          .map(
            ([k, v]) =>
              `<div class="event">${format.url(v, k)}${format.sub(v)}</div>`,
          )
          .join(""),
        "Publisher, account, targeting, dates and budget require separate review.",
      ) +
      editor(concept.id, concept.reviewVersion),
  );
}

export { copyblock, draft, asset };
