import * as format from "./format.js";
import { d } from "./state.js";
import { dialog } from "./dialog.js";
import { editor } from "./editor.js";
const copyblock = (title, text) =>
  format.box(title, `<div class="copy">${format.safe(text)}</div>`);
function draft(r) {
  dialog(
    `<span class="eyebrow">Private draft · ${format.safe(r.domain)}</span><h2>${format.safe(r.subject)}</h2>` +
      format.box(
        r.service,
        `<p>${format.safe(r.scope)}</p><a href="example-${format.safe(r.angle)}.html" target="_blank" rel="noopener noreferrer">Open printable example ↗</a>`,
      ) +
      format.box(
        "Evidence and delivery",
        `<p>${format.url(r.source, r.company + " · " + r.checked)}</p><p>${format.safe(r.fact)}</p><p>${r.roleSource ? format.url(r.roleSource, r.role + " · " + r.roleChecked) : ""}</p>${format.sub("From " + (r.sender || "unconfirmed"))}${format.sub("To " + (r.person || "unidentified") + " · " + (r.recipient || "no cleared address"))}${r.eligible ? format.chip("Needs separate delivery approval") : `<div class="warnbox">${format.safe([r.reason, ...r.unknowns].join(" · "))}</div>`}`,
      ) +
      copyblock("First message", r.first) +
      copyblock("Follow-up after a reply check", r.second) +
      copyblock("Call opener", r.call) +
      editor(r.id, r.version),
  );
}
function asset(a) {
  const media = d.media?.find((x) => x.id === a.id && x.version === a.version);
  dialog(
    `<span class="eyebrow">${format.safe(a.audience)} · ${format.safe(a.campaign)}</span><h2>${format.safe(a.headline)}</h2>
 ${media ? `<video controls playsinline preload="none" poster="${format.safe(a.id)}.png" src="${format.safe(a.id)}.mp4"></video>` : ""}` +
      format.box(
        "Timed script",
        a.script
          .map(
            (s) =>
              `<div class="event">${format.chip(s.at + " s")} ${format.safe(s.line)}</div>`,
          )
          .join("") +
          format.sub("Illustrative workflow · " + a.steps.join(" → ")),
      ) +
      copyblock("Organic post", a.post) +
      format.box(
        "Campaign destinations",
        Object.entries(a.urls)
          .map(
            ([k, v]) =>
              `<div class="event">${format.url(v, k)}${format.sub(v)}</div>`,
          )
          .join(""),
        "Publisher, account, targeting, dates and budget require separate review.",
      ) +
      editor(a.id, a.reviewVersion),
  );
}

export { copyblock, draft, asset };
