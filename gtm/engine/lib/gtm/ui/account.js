import { drafts } from "./state.js";
import { dialog } from "./dialog.js";
import { safe, chip, sub, button, url, box } from "./format.js";
function account(company) {
  const draft = drafts.find((x) => x.account === company.id);
  dialog(
    `<span class="eyebrow">${safe(company.segment)} · ${safe(company.domain)}</span><h2>${safe(company.name)}</h2>
 <div class="row">${chip("Fit " + company.fit)}${chip("Signal " + company.heat)}${chip("Rank " + company.rank)}${chip(company.action, company.suppressed || company.hold ? "warn" : "ok")}</div>
 ${company.needsOwner ? sub("Owner review · " + company.ownerVersion) : ""}<div class="controls">${draft ? button("Review messages", "draft", draft.id) : ""}${company.crm.map((c, i) => url(c.link, "CRM " + (i + 1))).join(" ")}</div>` +
      box(
        "Why this account",
        `<p>${safe(company.fact)}</p>${url(company.source, "Checked " + company.checked)}<p>${safe(company.context)}</p>${company.flags
          .concat(
            company.warm,
            company.crm.flatMap((c) => c.flags),
          )
          .map((x) => sub(x))
          .join(
            "",
          )}${company.relations.map((r) => `<p>${url(r.source, r.a + " / " + r.b)} ${safe(r.note)}</p>`).join("")}<details><summary>How fit was calculated</summary>${company.reasons.map((x) => sub(x.reason + " · " + x.points)).join("")}${company.sources.map((x) => `<div>${url(x.source, x.checked + " · " + x.status)}</div>`).join("")}</details>`,
      ) +
      box(
        "Recent evidence",
        company.evidence
          .map(
            (e) =>
              `<div class="event">${chip(e.kind + " · " + e.points)} ${url(e.source, e.at)}<p>${safe(e.fact)}</p>${sub(e.reason)}</div>`,
          )
          .join("") || sub("No current evidence."),
      ) +
      box(
        "People to verify",
        company.buyers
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
