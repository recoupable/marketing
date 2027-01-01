import { drafts } from "./state.js";
import { dialog } from "./dialog.js";
import { safe, chip, sub, button, url, box } from "./format.js";
function account(a) {
  const draft = drafts.find((x) => x.account === a.id);
  dialog(
    `<span class="eyebrow">${safe(a.segment)} · ${safe(a.domain)}</span><h2>${safe(a.name)}</h2>
 <div class="row">${chip("Fit " + a.fit)}${chip("Signal " + a.heat)}${chip("Rank " + a.rank)}${chip(a.action, a.suppressed || a.hold ? "warn" : "ok")}</div>
 ${a.needsOwner ? sub("Owner review · " + a.ownerVersion) : ""}<div class="controls">${draft ? button("Review messages", "draft", draft.id) : ""}${a.crm.map((c, i) => url(c.link, "CRM " + (i + 1))).join(" ")}</div>` +
      box(
        "Why this account",
        `<p>${safe(a.fact)}</p>${url(a.source, "Checked " + a.checked)}<p>${safe(a.context)}</p>${a.flags
          .concat(
            a.warm,
            a.crm.flatMap((c) => c.flags),
          )
          .map((x) => sub(x))
          .join(
            "",
          )}${a.relations.map((r) => `<p>${url(r.source, r.a + " / " + r.b)} ${safe(r.note)}</p>`).join("")}<details><summary>How fit was calculated</summary>${a.reasons.map((x) => sub(x.reason + " · " + x.points)).join("")}${a.sources.map((x) => `<div>${url(x.source, x.checked + " · " + x.status)}</div>`).join("")}</details>`,
      ) +
      box(
        "Recent evidence",
        a.evidence
          .map(
            (e) =>
              `<div class="event">${chip(e.kind + " · " + e.points)} ${url(e.source, e.at)}<p>${safe(e.fact)}</p>${sub(e.reason)}</div>`,
          )
          .join("") || sub("No current evidence."),
      ) +
      box(
        "People to verify",
        a.buyers
          .map(
            (c) =>
              `<div class="event">${url(c.source, c.name)}<p>${safe(c.title)}</p>${sub(c.role + " · " + c.checked + " · " + c.reason)}</div>`,
          )
          .join("") ||
          sub(
            "Research the person responsible for this work and who can approve it.",
          ),
      ),
  );
}

export { account };
