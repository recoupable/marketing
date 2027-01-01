(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    d = JSON.parse($("data").textContent),
    { counts: n, health: h, asOf } = d;
  const drafts = d.drafts,
    accounts = d.map.accounts;
  const sales = d.book.flatMap((b) => b.deals),
    agency = d.book.flatMap((b) => b.agency),
    weekly = d.book.flatMap((b) => b.weekly);
  const pending = new Map();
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
  let current = "Today",
    detail = null,
    reviewer = "",
    page = 0,
    filters = { q: "", lane: "all", mode: "all", order: "priority" };
  const safe = (value) =>
    String(value ?? "").replace(
      /[&<>"']/g,
      (ch) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[ch],
    );
  const num = (value) =>
    value == null ? "Unknown" : value.toLocaleString("en-US");
  const percent = (v) => (v == null ? "Unknown" : (v * 100).toFixed(1) + "%");
  const cash = (amount, currency, unit = 1) => {
    if (amount == null || !currency) return "Unknown";
    const fmt = new Intl.NumberFormat("en-US", { style: "currency", currency });
    return fmt.format(
      amount /
        (unit === 100
          ? 10 ** fmt.resolvedOptions().maximumFractionDigits
          : unit),
    );
  };
  const fee = (n, c) => cash(n, c, 100).replace(/\.00$/, "");
  const rates = () =>
    d.signed.totals
      .map(
        (r) =>
          `<div class="stats rates">${stat("Services MRR", fee(r.mrr, r.currency), r.clients + " active retainer" + (r.clients === 1 ? "" : "s"), "Results", true)}${stat("Services ARR", fee(r.arr, r.currency), "12 × current MRR", "Results")}${stat("Change in MRR", fee(r.netChange, r.currency), "Since " + r.previous, "Results")}${stat("Projects signed", fee(r.projectFees, r.currency), "Month to date · recorded fees", "Results")}</div>`,
      )
      .join("") ||
    '<p class="warnbox">Signed fees are unknown. Load executed agreements for reviewed wins to calculate MRR and ARR.</p>';
  const chip = (txt, mode = "") =>
    `<span class="chip ${mode}">${safe(txt)}</span>`;
  const sub = (text) => `<small>${safe(text)}</small>`;
  const url = (href, txt) => {
    try {
      const u = new URL(href);
      if (!["https:", "http:"].includes(u.protocol) || u.username || u.password)
        return "";
      return `<a rel="noopener noreferrer" target="_blank" href="${safe(u.href)}">${safe(txt)} ↗</a>`;
    } catch {
      return "";
    }
  };
  const button = (text, action, id = "", cls = "") =>
    `<button class="${cls}" data-action="${action}" data-id="${safe(id)}">${safe(text)}</button>`;
  const title = (a, b, c) =>
    `<span class="eyebrow">${safe(a)}</span><h1>${safe(b)}</h1><p class="muted">${safe(c)}</p>`;
  const stat = (a, b, c, tab, accent = false) =>
    `<button class="stat ${accent ? "accent" : ""}" data-action="open" data-id="${tab}">${safe(a)}<strong>${safe(num(b))}</strong>${sub(c)}</button>`;
  const box = (head, content, note = "") =>
    `<section class="box"><h2>${safe(head)}</h2>${note ? `<p class="muted">${safe(note)}</p>` : ""}${content}</section>`;
  const table = (head, rows, empty = "No records in this view") =>
    rows.length
      ? `<div class="scroll" tabindex="0"><table><thead><tr>${head.map((h) => `<th scope="col">${safe(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c ?? ""}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`
      : `<p class="muted">${safe(empty)}</p>`;
  const review = (id) => pending.get(id) ?? d.reviews.find((r) => r.id === id);
  const state = (id) =>
    chip(
      review(id)?.state || "Review",
      review(id)?.state === "accepted" ? "ok" : review(id) ? "warn" : "",
    );
  const nav = (tab) => {
    current = tab;
    document.querySelectorAll("nav button").forEach((b) => {
      if (b.dataset.id === tab) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });
    $("main").innerHTML = views[tab]();
    if (tab === "Accounts") search();
    window.scrollTo(0, 0);
  };
  const goto = (tab, mode) => {
    if (tab === "Accounts" && mode)
      filters = { q: "", mode, lane: "all", order: "priority" };
    page = 0;
    nav(tab);
  };
  const close = () => {
    $("detail").close();
    detail = null;
  };
  function dialog(body) {
    $("body").innerHTML = body;
    $("detail").showModal();
    $("detail").scrollTop = 0;
  }
  const accountButton = (a) =>
    button(a.name, "account", a.id, "link") + sub(a.domain);
  const dealTable = (rows) =>
    table(
      ["Opportunity", "Stage", "Buyer signal", "Task status", "Next step"],
      rows.map((r) => [
        button(r.name || "Open deal", "deal", r.id, "link") + sub(r.market),
        safe(r.stage || "Check stage") +
          sub(r.amount != null ? "CRM " + cash(r.amount, r.currency) : ""),
        safe(r.interest.replaceAll("_", " ")) + sub(r.offer),
        chip(r.attention, r.open && r.attention !== "Scheduled" ? "warn" : "") +
          sub(r.due) +
          (r.related.length
            ? sub(r.related.length + " related task · check first")
            : ""),
        safe(r.next),
      ]),
    );
  function showDeal(r) {
    dialog(
      `<span class="eyebrow">${safe(r.stage)} · ${safe(r.market)}</span><h2>${safe(r.name)}</h2>${url(r.link, "Open opportunity in Attio")}` +
        box(
          "What the buyer has asked for",
          `<p>${safe(r.rationale)}</p>${sub(r.evidence)}${sub("Reviewed " + r.checked)}`,
        ) +
        box(
          r.offer,
          `<p>${safe(r.next)}</p>${r.related.map((a) => chip("Related task · " + (a.due || "check date"), "warn")).join("")}`,
        ) +
        (r.draft
          ? copyblock(
              "Draft only · verify the latest thread and dates before use",
              r.draft,
            )
          : ""),
    );
  }
  const queueTable = (rows) =>
    table(
      ["Received", "Request", "Review", "Next step"],
      rows.map((r) => [
        safe(r.at) +
          sub(
            r.seen
              ? "Website matched"
              : r.tagged
                ? "Tagged"
                : "No exact match in window",
          ),
        url(r.link, r.name || "CRM note") + sub(r.reason),
        chip(r.disposition.replaceAll("_", " "), r.actionable ? "warn" : "") +
          sub(
            r.onList
              ? "In agency list"
              : r.task
                ? "Linked task"
                : "No direct task",
          ),
        button(
          r.actionable ? "Review with " + r.assigned : "Details",
          "inquiry",
          r.id,
        ),
      ]),
    );
  const sortedSales = sales
    .filter((d) => d.open)
    .sort(
      (a, b) =>
        b.rank - a.rank ||
        Number(b.attention === "Overdue") - Number(a.attention === "Overdue") ||
        (a.due || "").localeCompare(b.due || ""),
    );
  function today() {
    const focus = accounts
      .filter((a) => !a.suppressed && !a.hold && a.heat > 0)
      .slice(0, 5);
    return (
      title(
        "Private · " + asOf + " UTC",
        "Music rights and funds",
        "Signed services revenue comes first. Review the strongest buyer request, then check new signals and permissions.",
      ) +
      (!h.crmCurrent
        ? '<div class="warnbox">Both current CRM snapshots and the private exclusion file are required before activation.</div>'
        : "") +
      rates() +
      `<div class="stats">${stat("Deal follow-up", n.needsNextStep, "Of " + n.sales + " open deals", "Pipeline")}${stat("Inbox review", n.triage, "Check original requests", "Inbox")}${stat("Current signals", n.signal, "Of " + n.domains + " domains", "Accounts")}${stat("Outreach drafts", n.drafts, n.eligible + " eligible for review", "Studio")}${stat("Creative", n.creative, "Private concepts", "Studio")}</div>` +
      box(
        "Review these deals first",
        dealTable(sortedSales.slice(0, 4)) +
          `<div class="row controls">${button("All pipeline work", "open", "Pipeline")}${sub("Open a deal for its source, service offer and next action.")}</div>`,
      ) +
      `<div class="columns"><div>${box("Requests to check", queueTable(d.inbox.queue.filter((x) => x.actionable).slice(0, 4)))}</div>
 <div>${box("Reasons to investigate", focus.map((a) => `<div class="event">${accountButton(a)}<p>${safe(a.signal.fact)}</p>${chip(a.action)} ${url(a.signal.source, "Source")}</div>`).join("") || sub("No recent signals with a resolved account."), "These events help prioritize research. They do not establish demand.")}</div></div>` +
      box(
        "Before distribution",
        `<p>${n.held} accounts need identity or relationship checks. ${n.checkOwner} more need an account owner review. ${n.companies} music companies pass the company screen. ${n.eligible} email drafts pass the sender, address and permission checks.</p><div class="row">${button("Review eligibility", "open", "Audiences")}${button("View data quality", "open", "Sources")}</div>`,
      )
    );
  }
  const options = (obj, selected) =>
    Object.entries(obj)
      .map(
        ([v, title]) =>
          `<option value="${safe(v)}" ${v === selected ? "selected" : ""}>${safe(title)}</option>`,
      )
      .join("");
  function market() {
    const lanes = {
      all: "All segments",
      ...Object.fromEntries(
        [...new Set(accounts.map((a) => a.segment))]
          .sort()
          .map((k) => [k, k[0].toUpperCase() + k.slice(1)]),
      ),
    };
    return (
      title(
        "Account research",
        "Fit and recent evidence",
        "Each row represents a domain. Related labels, funds and overlapping identities can share a buyer.",
      ) +
      `<div class="controls"><input id="query" type="search" placeholder="Search companies, roles, people or facts" aria-label="Search accounts" value="${safe(filters.q)}"><select id="lane" aria-label="Segment">${options(lanes, filters.lane)}</select><select id="mode" aria-label="Work needed">${options({ all: "All accounts", signal: "Current signals", ready: "Ready for contact review", held: "Held or protected", warm: "Relationship research", stale: "Refresh evidence", missing: "Find a buyer", open: "Unrestricted research" }, filters.mode)}</select><select id="order" aria-label="Sort by">${options({ priority: "Priority", fit: "Best fit", heat: "Strongest signal", name: "Company name" }, filters.order)}</select>${button("Reset", "reset")}</div><div id="map"></div>`
    );
  }
  function chart(rows) {
    const max = Math.min(
      100,
      Math.max(
        20,
        Math.ceil(Math.max(...rows.map((a) => a.heat), 0) / 10) * 10,
      ),
    );
    const groups = new Map();
    for (const a of rows) {
      const k = a.fit + "/" + a.heat;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
    }
    const points = [...groups.values()]
      .sort((a, b) => b.length - a.length)
      .map((g) => {
        const a = g[0],
          x = 46 + a.fit * 5.86,
          y = 224 - (a.heat * 194) / max;
        const t =
          g.length > 1
            ? g.length + " accounts at " + a.fit + " fit, " + a.heat + " signal"
            : a.name + " · " + a.fit + " fit, " + a.heat + " signal";
        return `<circle cx="${x}" cy="${y}" r="${5 + Math.min(11, 2 * Math.log2(g.length))}" class="${g.every((x) => x.hold || x.suppressed) ? "dim" : a.heat ? "active" : ""}" data-action="${g.length === 1 ? "account" : "cluster"}" data-id="${a.id}"><title>${safe(t)}</title></circle>`;
      })
      .join("");
    return `<svg role="img" aria-label="Account fit from zero to one hundred against current signal points. Points also appear in the table." viewBox="0 0 660 272"><text x="8" y="12">Signal</text>${[0, 0.5, 1].map((i) => `<path d="M46 ${224 - 194 * i} H633" stroke="#dbe3dd" fill="none"/><text x="8" y="${228 - 194 * i}">${i * max}</text>`).join("")}${[0, 25, 50, 75, 100].map((i) => `<text text-anchor="middle" x="${46 + i * 5.86}" y="250">${i}</text>`).join("")}<text text-anchor="middle" x="333" y="270">Company fit</text>${points}</svg>`;
  }
  let filtered = [];
  function search() {
    const q = filters.q.trim().toLowerCase();
    filtered = accounts.filter(
      (a) =>
        (filters.lane === "all" || filters.lane === a.segment) &&
        {
          all: true,
          signal: a.heat > 0,
          ready: a.ready,
          held: a.suppressed || a.hold,
          warm: a.warm.length > 0,
          stale: a.flags.includes("Refresh company evidence"),
          missing: !a.buyer,
          open: !a.suppressed && !a.hold,
        }[filters.mode] &&
        [
          a.name,
          a.domain,
          a.fact,
          a.signal?.fact,
          a.action,
          ...a.buyers.flatMap((b) => [b.name, b.title]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q),
    );
    if (filters.order !== "priority")
      filtered.sort((a, b) =>
        filters.order === "name"
          ? a.name.localeCompare(b.name)
          : b[filters.order] - a[filters.order],
      );
    const slice = filtered.slice(page * 30, page * 30 + 30);
    $("map").innerHTML =
      `<div class="columns"><div>${box("Fit and signal", chart(filtered) + sub("Larger points group accounts. Blue indicates a current signal. Grey groups are fully held."))}</div><div><div class="stats">${stat("Domains", filtered.length, "In this selection", "Accounts")}${stat("Ready", filtered.filter((a) => a.ready).length, "For contact review", "Accounts")}${stat("Held", filtered.filter((a) => a.suppressed || a.hold).length, "Owner or identity", "Accounts")}${stat("Buyer role", filtered.filter((a) => a.buyer).length, "Recently verified", "Accounts")}</div>${sub("Rank uses 55% fit and 45% signal. Signal weight halves every 30 days. Holds take precedence over scores.")}</div></div>` +
      table(
        ["Company", "Segment", "Fit", "Signal", "Rank", "Next action"],
        slice.map((a) => [
          accountButton(a),
          safe(a.segment) + sub(a.country),
          num(a.fit),
          num(a.heat) + sub(a.signal?.kind),
          num(a.rank),
          chip(
            a.action,
            a.suppressed || a.hold ? "warn" : a.ready ? "ok" : "",
          ) + sub(a.buyer?.name),
        ]),
      ) +
      `<div class="row controls">${page > 0 ? button("Previous", "back") : ""}${sub(filtered.length ? page * 30 + 1 + "–" + (page * 30 + slice.length) + " of " + filtered.length : "No matching companies")}${filtered.length > (page + 1) * 30 ? button("Next", "next") : ""}</div>`;
  }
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
  function inbox() {
    const { queue, reconciliation: r, web } = d.inbox;
    return (
      title(
        "Hand-off",
        "Website inbox",
        "Check the person and prior correspondence before routing. A matched website ID confirms capture, not fit.",
      ) +
      (r
        ? `<div class="stats">${stat(
            "Submission events",
            r.reduce((n, x) => n + x.events, 0),
            "With receipt IDs",
            "Inbox",
          )}${stat("Exact matches", r.filter((x) => x.matched).length, "One event and one note", "Inbox")}${stat("Already on list", r.filter((x) => x.listed).length, "Matched person", "Inbox")}${stat("Review", n.triage, "Across all notes", "Inbox")}</div>`
        : "") +
      box(
        "Review first",
        queueTable(queue.filter((x) => x.actionable)),
        "Read the original note before deciding whether to reply.",
      ) +
      (web
        ? box(
            "Website receipts",
            table(
              ["Path", "Receipt", "Events", "Notes", "Reconciliation"],
              r.map((x) => [
                safe(x.path),
                safe(x.lookup),
                num(x.events),
                num(x.notes),
                chip(x.matched ? "Matched" : "Check", x.matched ? "" : "warn"),
              ]),
            ),
            "UTC starting " +
              web.query.since.slice(0, 10) +
              " through the day before " +
              web.query.until.slice(0, 10) +
              ". The receipt is displayed as a short fingerprint.",
          )
        : "") +
      box(
        "All reviewed and held messages",
        queueTable(queue.filter((x) => !x.actionable)),
        d.inbox.people +
          " people across " +
          queue.length +
          " advisory notes. Review categories stay local.",
      )
    );
  }
  function pipeline() {
    const open = agency
      .filter((x) => x.open)
      .sort((a, b) => a.tasks - b.tasks || a.created.localeCompare(b.created));
    const rows = (arr) =>
      table(
        ["Agency lead", "Stage", "Owner", "Direct task", "List date"],
        arr.map((a) => [
          url(a.link, a.name) + sub(a.companyName),
          safe(a.stage || "Check"),
          a.assigned ? "Assigned" : "Check",
          chip(
            a.attention,
            a.open && a.attention !== "Scheduled" ? "warn" : "",
          ) + sub(a.due),
          safe(a.created),
        ]),
      );
    return (
      title(
        "Relationship management",
        "Pipeline follow-up",
        "Deal values come from CRM records. Sales deals and agency entries use separate record systems and can overlap.",
      ) +
      box(
        "Open deals",
        dealTable(sortedSales),
        "Buyer requests for fees rank first. Review related tasks and any scheduled meetings before acting.",
      ) +
      box(
        "Coverage",
        sub(
          d.outside.openDeals +
            " open deals and " +
            d.outside.openLeads +
            " open lead entries lack a verified fit for this market. " +
            d.outside.stale +
            " deal reviews need updating. " +
            d.unmatched +
            " reviews lack a current deal match.",
        ),
      ) +
      box(
        "Agency leads",
        rows(open),
        open.filter((a) => !a.tasks).length +
          " open entries have no task linked directly to the person.",
      ) +
      box(
        "Weekly account reviews",
        table(
          ["Account", "Status", "Due", "Next action"],
          weekly.map((w) => [
            url(w.link, w.name || "Account") + sub(w.domain),
            safe(w.stage || w.kind),
            chip(w.attention, w.attention !== "Planned" ? "warn" : "") +
              sub(w.due),
            safe(w.next || "Agree on a next step"),
          ]),
        ),
      ) +
      `<details><summary>Closed outcomes</summary>${dealTable(sales.filter((r) => !r.open))}${rows(agency.filter((x) => !x.open))}</details>`
    );
  }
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
  function editor(id, version, newsItem = false) {
    detail = { id, version };
    const previous = review(id);
    return box(
      newsItem ? "Evidence review" : "Editorial review",
      `<p>${state(id)} ${sub("Version " + version.slice(0, 12))}</p>
 <label>Reviewer<input id="reviewer" autocomplete="off" maxlength="100" value="${safe(reviewer || previous?.reviewer)}"></label>
 <label>${newsItem ? "Verified fact, in your own words" : "Review notes"}<textarea rows="3" maxlength="1500" id="notes">${safe(previous?.note)}</textarea></label>
 <div class="row">${button(newsItem ? "Use verified fact" : "Accept draft", "review", "accepted")}${button("Request edit", "review", "rework")}${button("Decline", "review", "declined")}</div>
 <small id="problem" role="alert"></small>`,
      "Save reviews to a local file and import it with the private CLI. This does not send, publish, upload or approve spend.",
    );
  }
  function studio() {
    return (
      title(
        "Review queue",
        "Outreach and campaigns",
        "Source-linked conversations, short video scripts and tracked landing pages. Review the specific version and destination separately before launch.",
      ) +
      (d.posts
        ? box(
            "LinkedIn company receipts",
            table(
              ["Concept", "Account", "Result", "Source"],
              d.posts.items.map((p) => [
                safe(p.concept),
                safe(p.company),
                safe(p.state),
                p.url ? url(p.url, "View post") : sub("No confirmed URL"),
              ]),
            ),
            "Checked " +
              d.posts.asOf +
              ". Provider acceptance and publication are separate steps.",
          )
        : "") +
      box(
        "Outreach",
        table(
          ["Account", "Recipient", "Reason", "Editorial status", "Draft"],
          drafts.map((r) => [
            safe(r.company),
            safe(r.person || "Research buyer") + sub(r.role),
            safe(r.service) + sub(r.checked),
            state(r.id) +
              sub(r.eligible ? "Eligible for separate approval" : "On hold"),
            button("Open draft", "draft", r.id),
          ]),
          "No accounts with current evidence passed the drafting screen.",
        ),
      ) +
      `<div class="row between"><h2>Creative library</h2>${sub("15 seconds · 9 × 16 · original concepts")}</div>
 <div class="grid">${d.assets.map((a) => `<article class="card"><div class="row">${chip(a.audience)}${state(a.id)}</div><h2>${safe(a.headline)}</h2><p>${safe(a.lesson)}</p>${sub(a.path + " · " + a.funnel)}${button("Review concept", "asset", a.id)}</article>`).join("")}</div>`
    );
  }
  const copyblock = (title, text) =>
    box(title, `<div class="copy">${safe(text)}</div>`);
  function draft(r) {
    dialog(
      `<span class="eyebrow">Private draft · ${safe(r.domain)}</span><h2>${safe(r.subject)}</h2>` +
        box(
          r.service,
          `<p>${safe(r.scope)}</p><a href="example-${safe(r.angle)}.html" target="_blank" rel="noopener noreferrer">Open printable example ↗</a>`,
        ) +
        box(
          "Evidence and delivery",
          `<p>${url(r.source, r.company + " · " + r.checked)}</p><p>${safe(r.fact)}</p><p>${r.roleSource ? url(r.roleSource, r.role + " · " + r.roleChecked) : ""}</p>${sub("From " + (r.sender || "unconfirmed"))}${sub("To " + (r.person || "unidentified") + " · " + (r.recipient || "no cleared address"))}${r.eligible ? chip("Needs separate delivery approval") : `<div class="warnbox">${safe([r.reason, ...r.unknowns].join(" · "))}</div>`}`,
        ) +
        copyblock("First message", r.first) +
        copyblock("Follow-up after a reply check", r.second) +
        copyblock("Call opener", r.call) +
        editor(r.id, r.version),
    );
  }
  function asset(a) {
    const media = d.media?.find(
      (x) => x.id === a.id && x.version === a.version,
    );
    dialog(
      `<span class="eyebrow">${safe(a.audience)} · ${safe(a.campaign)}</span><h2>${safe(a.headline)}</h2>
 ${media ? `<video controls playsinline preload="none" poster="${safe(a.id)}.png" src="${safe(a.id)}.mp4"></video>` : ""}` +
        box(
          "Timed script",
          a.script
            .map(
              (s) =>
                `<div class="event">${chip(s.at + " s")} ${safe(s.line)}</div>`,
            )
            .join("") + sub("Illustrative workflow · " + a.steps.join(" → ")),
        ) +
        copyblock("Organic post", a.post) +
        box(
          "Campaign destinations",
          Object.entries(a.urls)
            .map(([k, v]) => `<div class="event">${url(v, k)}${sub(v)}</div>`)
            .join(""),
          "Publisher, account, targeting, dates and budget require separate review.",
        ) +
        editor(a.id, a.reviewVersion),
    );
  }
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
          [
            "Destination",
            "Eligible work addresses",
            "Editorial status",
            "Check",
          ],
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
  function results() {
    const { web } = d.inbox,
      r = d.funnel,
      g = d.signed.goal;
    return (
      title(
        "Measurement",
        "Signed services and cash",
        "MRR includes active retainers. ARR annualizes that rate. Fixed projects and collected cash are separate. Values stay in the original currency.",
      ) +
      rates() +
      (g
        ? box(
            "Services goal · " + g.by,
            table(
              [
                "Target MRR",
                "Target ARR",
                g.past ? "Rate on target date" : "Rate if open terms continue",
                g.past ? "Shortfall" : "New monthly fees needed",
              ],
              [
                [
                  fee(g.mrr, g.currency),
                  fee(g.arr, g.currency),
                  fee(g.atGoal, g.currency),
                  fee(g.gap, g.currency),
                ],
              ],
            ),
            "Applies only signed recurring starts and ends. Assumes open terms continue. Unverified wins or missing currency coverage leave the gap unknown.",
          )
        : "") +
      box(
        "Recurring fees",
        d.signed.totals
          .map(
            (t) =>
              `<p>${fee(t.last, t.currency)} on ${safe(t.previous)} → ${fee(t.mrr, t.currency)} on ${safe(asOf)}. ${fee(t.uncredited, t.currency)} has no verified acquisition source.</p>` +
              table(
                ["Account", "Change", "Prior MRR", "Current MRR", "Difference"],
                t.changes.map((x) => [
                  safe(x.company),
                  safe(x.type),
                  fee(x.before, t.currency),
                  fee(x.after, t.currency),
                  fee(x.delta, t.currency),
                ]),
                "No movements between these dates.",
              ),
          )
          .join("") +
          sub(d.signed.missing + " reviewed wins without agreement records."),
        "The annualized rate is a projection. It does not establish a guaranteed term or cash receipt.",
      ) +
      box(
        "Agreement register",
        table(
          ["Account", "Service", "Term", "Fee", "Evidence"],
          d.signed.ledger.map((r) => [
            url(r.link, r.company) + sub(r.source),
            safe(r.line) + sub(r.kind),
            safe(r.starts) +
              sub(r.ends || "Ongoing") +
              chip(
                r.active ? "Active" : "Outside period",
                r.active ? "ok" : "",
              ),
            fee(r.amount, r.currency) +
              sub(r.kind === "retainer" ? "Monthly rate" : "Entire project") +
              (r.conditional
                ? sub(fee(r.conditional, r.currency) + " conditional")
                : ""),
            safe(r.terms) +
              sub((r.reviewDue ? "Review overdue · " : "Checked ") + r.checked),
          ]),
          "No executed agreements loaded.",
        ),
        "The fee column shows contract terms. Only incoming payments enter cash.",
      ) +
      (web
        ? box(
            "Website events",
            table(
              ["Event", "Count", "Visitors"],
              web.data.map((e) => [
                safe(e.eventName),
                num(e.count),
                num(e.visitors),
              ]),
            ),
            web.query.since.slice(0, 10) +
              " until " +
              web.query.until.slice(0, 10) +
              " exclusive, UTC. Visitors may trigger several events. These rows are independent.",
          )
        : "") +
      (web?.forms?.length
        ? box(
            "Intake by form",
            table(
              ["Form", "Event", "Attempts", "Visitors"],
              web.forms.map((f) => [
                safe(f.path),
                safe(f.eventName),
                num(f.count),
                num(f.visitors),
              ]),
            ),
            "An individual can try more than once or use multiple forms. Visitor counts overlap.",
          )
        : "") +
      (web?.failures?.length
        ? box(
            "Failed attempts",
            table(
              ["Reason", "Response group", "Attempts", "Visitors"],
              web.failures.map((f) => [
                safe(f["eventData/reason"]),
                safe(f.detail?.replaceAll("_", " ") || "No detail recorded"),
                num(f.count),
                num(f.visitors),
              ]),
            ),
            "Failure groups use coarse response types. The earlier rejected category alone cannot distinguish an invalid request from an unavailable service.",
          )
        : "") +
      (web?.channel?.length
        ? box(
            "Website campaign tags",
            table(
              ["Event", "Campaign", "Recorded events"],
              web.channel.map((r) => [
                safe(r.eventName),
                safe(r.utmCampaign || "No verified tag"),
                num(r.count),
              ]),
            ),
            "A tag establishes a visit source. Signed services require a reviewed journey.",
          )
        : "") +
      box(
        "Creative decisions",
        table(
          [
            "Creative",
            "Period",
            "Spend",
            "Impressions",
            "CTR",
            "Frequency",
            "Qualified",
            "Won",
            "Active MRR",
            "Fixed fees",
            "Net cash",
            "Review",
          ],
          r.campaigns.map((c) => [
            safe(c.creative) + sub(c.channel + " / " + c.campaign),
            safe(c.from) + sub(c.to),
            cash(c.spend, c.currency, 100),
            num(c.impressions),
            percent(c.ctr),
            c.frequency?.toFixed(2) ?? "Unknown",
            num(c.qualified),
            num(c.won),
            fee(c.mrr, c.currency),
            fee(c.projects, c.currency),
            cash(c.net, c.currency, 100),
            chip(c.decision, c.complete ? "" : "warn") + sub(c.source),
          ]),
          "No verified spend imported.",
        ),
        "Incomplete tracking keeps downstream outcomes unknown. Review recommendations never change ad delivery.",
      ) +
      box(
        "Collected and refunded",
        table(
          ["Product", "Currency", "Collected", "Refunded", "Net"],
          r.net.map((m) => [
            safe(m.product),
            safe(m.currency),
            cash(m.collected, m.currency, 100),
            cash(m.refunded, m.currency, 100),
            cash(m.net, m.currency, 100),
          ]),
          "No verified receipt linked to a win. Cash return is unknown.",
        ),
        r.events +
          " linked events · " +
          r.uniqueWon +
          " distinct wins · " +
          r.exceptions.length +
          " events needing reconciliation",
      ) +
      box(
        "Payment detail",
        table(
          ["Date", "Product", "Kind", "Amount", "Campaign evidence"],
          r.paths.flatMap((p) =>
            p.events
              .filter((e) => ["payment", "refund"].includes(e.kind))
              .map((e) => [
                safe(e.at.slice(0, 10)),
                safe(e.product),
                safe(e.kind),
                fee(e.amount, e.currency),
                safe(p.first?.campaign || "Unattributed"),
              ]),
          ),
          "No linked payments.",
        ),
        "Only reviewed charge IDs and verified refunds are included. This may cover part of the business.",
      ) +
      box(
        "Journey ledger",
        table(
          ["Journey", "First evidence", "Assists", "Stages"],
          r.paths.map((j) => [
            safe(j.id),
            safe(j.first?.creative || "Unknown") + sub(j.first?.basis),
            safe(j.assists.map((a) => a.creative).join(", ")),
            safe(j.stages.join(" → ")),
          ]),
          "No linked sales journeys imported.",
        ) + r.exceptions.map((e) => sub(e.id + " · " + e.reason)).join(""),
      ) +
      box(
        "Historical funnel register",
        table(
          ["Funnel", "Owner", "Primary outcome", "Next step", "Review"],
          d.portfolio.map((f) => [
            safe(f.id + " · " + f.name) + sub(f.state),
            safe(f.owner),
            safe(f.measure),
            safe(f.next),
            safe(f.review) + sub(f.verified),
          ]),
          "No private funnel register loaded.",
        ),
        "The register shows the last recorded plan. Verify outdated dates before taking action.",
      )
    );
  }
  function sources() {
    const o = d.overlap;
    return (
      title(
        "Data checks",
        "Sources and coverage",
        "This is a local snapshot. Refresh before a decision. The page makes no background requests.",
      ) +
      box(
        "Connected records",
        table(
          ["CRM", "Read at", "People", "Companies", "Deals"],
          d.book.map((b, i) => [
            safe(b.workspace),
            safe(h.attio[i]?.at),
            num(b.totals.people),
            num(b.totals.companies),
            num(b.totals.deals),
          ]),
          "No CRM snapshots.",
        ) +
          (o
            ? `<p>${num(o.contactPairs)} contact pairs and ${num(o.companyPairs)} company pairs have unique exact keys across workspaces. ${num(o.dealOverlaps.length)} deal overlaps use a direct person link. No records were merged.</p>`
            : "") +
          sub(
            "CRM and exclusions " +
              (h.crmCurrent ? "checked" : "incomplete or stale") +
              " · " +
              h.exclusions +
              " registry exclusions. Source counts precede personal-list exclusions.",
          ),
      ) +
      box(
        "Research coverage",
        table(
          ["Source", "Coverage"],
          [
            [
              "Company source checks",
              h.evidence.checked
                ? h.evidence.renewed +
                  " confirmed of " +
                  h.evidence.checked +
                  " · " +
                  h.evidence.changed +
                  " changed · " +
                  h.evidence.unavailable +
                  " unavailable · " +
                  h.evidence.manual +
                  " manual review · " +
                  safe(h.evidence.asOf)
                : "Not checked",
            ],
            ["Relationship research", num(d.coverage.imported) + " rows"],
            ["Source rows to resolve", num(d.coverage.unresolved)],
            ["CRM targets missing domains", num(d.map.missing.length)],
            ["Signals missing account", num(d.map.unmatchedSignals)],
            [
              "TAM Map team API",
              h.tam
                ? num(h.tam.records) + " records · " + safe(h.tam.asOf)
                : "No hosted import",
            ],
            [
              "Public hiring boards",
              h.jobs
                ? h.jobs.boards +
                  " boards · " +
                  h.jobs.count +
                  " signals · " +
                  safe(h.jobs.asOf) +
                  (h.jobs.current ? "" : " · stale")
                : "Not loaded",
            ],
            [
              "Channel permissions",
              h.permissions
                ? "Suppression review current"
                : "Needs a current suppression review",
            ],
            ["Sender", h.sender ? "Configured" : "Unconfirmed"],
            ["Previous editorial decisions", num(d.retired) + " superseded"],
          ],
        ),
      ) +
      box(
        "Private operation",
        "<p>Use the offline build to update research. The read-only refresh checks the configured CRM sources and public boards. Export your reviews before closing the page. Only the separate operator command can act on a specific, reviewed request.</p>" +
          sub("Snapshot " + d.version.slice(0, 16)),
      )
    );
  }
  function download() {
    if (!pending.size) {
      dialog(
        box(
          "Save decisions",
          "<p>Open News, Studio or Audiences, review an item and choose a decision. Saving creates a local JSON file. No network request is sent.</p>",
        ),
      );
      return;
    }
    const blob = new Blob([JSON.stringify([...pending.values()], null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "reviews-" + asOf + "-" + d.version.slice(0, 8) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    $("notice").textContent =
      "Import the downloaded file with the review command.";
    setTimeout(() => {
      $("notice").textContent = "";
    }, 5000);
  }
  $("nav").innerHTML = Object.keys(views)
    .map((v) => button(v, "open", v))
    .join("");
  $("health").textContent =
    (h.demo ? "Fictional demo" : "Local snapshot") + " · " + asOf + " UTC";
  $("export").onclick = download;
  $("close").onclick = close;
  document.addEventListener("input", (e) => {
    const k = e.target.id;
    if (["query", "lane", "mode", "order"].includes(k)) {
      filters[k === "query" ? "q" : k] = e.target.value;
      page = 0;
      search();
    }
  });
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const { action, id } = b.dataset;
    if (action === "open")
      return goto(id, id === "Accounts" ? "all" : undefined);
    if (action === "reset") return goto("Accounts", "all");
    if (action === "next" || action === "back") {
      page += action === "next" ? 1 : -1;
      search();
      $("map").scrollIntoView();
      return;
    }
    if (action === "cluster") {
      const a = accounts.find((x) => x.id === id);
      return dialog(
        box(
          "Accounts at this point",
          filtered
            .filter((x) => x.fit === a.fit && x.heat === a.heat)
            .map(
              (r) =>
                `<div class="event">${accountButton(r)}${chip(r.action)}</div>`,
            )
            .join(""),
        ),
      );
    }
    if (action === "deal") return showDeal(sales.find((x) => x.id === id));
    if (action === "news")
      return inspectNews(d.news.items.find((x) => x.id === id));
    if (action === "account") return account(accounts.find((a) => a.id === id));
    if (action === "inquiry") {
      const r = d.inbox.queue.find((x) => x.id === id);
      return dialog(
        box(
          "Check the original request",
          `<p>${safe(r.reason)}</p>${url(r.link, "Open person in CRM")}${sub(r.at + " · " + r.disposition + " · " + r.assigned)}`,
        ) +
          (r.reply
            ? copyblock("Possible reply after checking correspondence", r.reply)
            : ""),
      );
    }
    if (action === "draft") return draft(drafts.find((x) => x.id === id));
    if (action === "asset") return asset(d.assets.find((x) => x.id === id));
    if (action === "list") {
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
    if (action === "review" && detail) {
      reviewer = $("reviewer").value.trim();
      const note = $("notes").value.trim();
      if (
        detail.id.startsWith("news-") &&
        id === "accepted" &&
        note.trim().length < 12
      ) {
        $("problem").textContent =
          "Add a verified fact before confirming the signal.";
        $("notes").focus();
        return;
      }
      if (reviewer.length < 2) {
        $("problem").textContent = "Add the reviewer name.";
        $("reviewer").focus();
        return;
      }
      const y = window.scrollY;
      pending.set(detail.id, {
        ...detail,
        state: id,
        at: new Date().toISOString(),
        reviewer,
        note,
      });
      $("export").textContent = "Save reviews (" + pending.size + ")";
      close();
      nav(current);
      window.scrollTo(0, y);
    }
  });
  function openTab() {
    const name = location.hash.slice(1);
    goto(Object.hasOwn(views, name) ? name : "Today");
  }
  window.addEventListener("hashchange", openTab);
  openTab();
})();
