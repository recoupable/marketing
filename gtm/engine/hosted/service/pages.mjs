const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const money = (cents) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(cents / 100);
const when = (iso) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso)) + " ET";
const style = `
*{box-sizing:border-box}html{background:#f5f9f8;color:#152e37;font-family:"DM Sans",system-ui,-apple-system,sans-serif;line-height:1.5}body{margin:0}
main{max-width:1132px;padding:0 clamp(18px,4vw,52px) 45px;margin:auto}
nav,.row,footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:14px}
nav{padding:20px 0;border-bottom:1px solid #c8d9d8;margin-bottom:30px}
.brand{font-size:24px;letter-spacing:-1.15px;font-weight:750}.brand span{font-size:14px;font-weight:500;letter-spacing:0;margin-left:7px}
form{margin:0}a{color:inherit;text-decoration-thickness:1px;text-underline-offset:4px}button,input{font:inherit;border:0;border-radius:10px;padding:12px 19px}
input{width:100%;border:1px solid #97b3b1;background:white;color:inherit;min-width:0}
button{font-weight:630;background:#d6ff62;color:#132b26;cursor:pointer}button:hover{background:#bfed45}
.link{background:transparent;padding-inline:0;font-size:.9rem}.link:hover{background:transparent;text-decoration:underline}
:focus-visible{outline:3px solid #007ebd;outline-offset:4px}
h1,h2,p{margin:0}h1,h2{text-wrap:balance}p{text-wrap:pretty}.cards strong,.details,.eyebrow{font-variant-numeric:tabular-nums}h1{font-size:clamp(29px,4.3vw,49px);letter-spacing:-.045em;line-height:1.1;margin:6px 0 12px}
h2{font-size:22px;letter-spacing:-.024em;margin:22px 0 9px}
small,.details,.note,footer{font-size:.88rem;color:#455d61}.note{margin:8px 0 20px}
.hero{background:#132b26;color:white;border-radius:19px;padding:clamp(20px,3.6vw,35px);margin:20px 0}
.hero .details{color:#d3e5e2}.hero .eyebrow{color:#d6ff62}.eyebrow{font:600 .74rem/1.35 "IBM Plex Mono",ui-monospace,monospace;text-transform:uppercase;letter-spacing:.065em}
.cards,.paths{display:grid;gap:13px;grid-template-columns:repeat(4,minmax(0,1fr))}
.paths{grid-template-columns:repeat(3,minmax(0,1fr))}.cards a,.paths a,.sign,.warn{border:1px solid #d3e0dc;background:white;border-radius:14px;padding:19px;text-decoration:none}
.cards a:hover,.paths a:hover{border-color:#007ebd}.cards strong{font-size:clamp(24px,3vw,38px);display:block;letter-spacing:-.045em;margin:6px 0;line-height:1.25;overflow-wrap:anywhere}
.paths b{font-size:1.05rem}.paths small{display:block;margin-top:6px}.warn{background:#fff8df;border-color:#ebd58c;margin:13px 0}
footer{margin-top:27px;border-top:1px solid #d3e0dc;padding-top:18px;justify-content:flex-start}
.sign{max-width:460px;margin:10vh auto;padding:26px}.sign h1{font-size:33px}.sign form{display:grid;gap:14px;margin-top:24px}.sign p{margin-top:8px}
@media(max-width:790px){.cards,.paths{grid-template-columns:repeat(2,minmax(0,1fr))}.cards a,.paths a{padding:15px}.hero{display:block}.hero form{margin-top:16px}}
@media(max-width:470px){.paths{grid-template-columns:1fr}.cards{gap:8px}.cards a{padding:12px}.cards small{font-size:.78rem}.brand{font-size:21px}.sign{margin:7vh auto}.brand span{margin-left:4px}}
`;
const page = (content) =>
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Growth Desk · Recoup</title><link rel="icon" href="data:,"><style>' +
  style +
  "</style></head><body><main>" +
  content +
  "</main></body></html>";
const post = (path, label, csrf, compact = false) =>
  '<form method="post" action="/' +
  path +
  '"><input type="hidden" name="csrf" value="' +
  esc(csrf) +
  '"><button type="submit"' +
  (compact ? ' class="link"' : "") +
  ">" +
  esc(label) +
  "</button></form>";
const nav = (token) =>
  '<nav><div class="brand">recoup <span>/ Growth Desk</span></div>' +
  post("logout", "Sign out", token, true) +
  "</nav>";
export function login(bad = false) {
  return page(
    '<section class="sign"><p class="eyebrow">Recoup · Private</p><h1>Growth Desk</h1><p>Sign in to see the current report.</p><form method="post" action="/signin"><label for="pass">Owner access key</label><input type="password" name="key" autocomplete="current-password" id="pass" maxlength="64" required>' +
      (bad ? '<p role="alert">That key didn’t work. Try again.</p>' : "") +
      '<button type="submit">Sign in</button></form></section>',
  );
}
export function home(view, token, canRun, now = Date.now()) {
  if (!view)
    return page(
      nav(token) +
        "<h1>Waiting for the first report</h1><p>Install the verified snapshot in the private store to begin.</p>",
    );
  const { state, report, fallback } = view;
  const { body } = state,
    s = report.status;
  const dir = "/desk/" + (fallback ? body.previous : body.current) + "/";
  const busy = body.lease?.until > now;
  const warnings = [...s.warnings];
  if (fallback)
    warnings.unshift(
      "The latest copy could not be verified. This is the previous report.",
    );
  if (body.lease && !busy)
    warnings.push("The last run was interrupted. You can try again.");
  if (body.failure)
    warnings.push(
      "The refresh on " +
        when(body.failure.at) +
        " stopped during " +
        body.failure.step +
        ". This report is unchanged.",
    );
  if (!canRun)
    warnings.push(
      "Live refresh is unavailable until the read connections are configured.",
    );
  const today = new Date(now).toISOString().slice(0, 10);
  if (s.asOf < today)
    warnings.push(
      "This report is from " +
        s.asOf +
        " UTC. Check source dates before using it.",
    );
  if (s.reviewBy < today)
    warnings.push(
      "Signed deal reviews expired on " +
        s.reviewBy +
        ". Confirm stages and update the private inputs first.",
    );
  const card = (name, value, desc, url) =>
    '<a href="' +
    dir +
    url +
    '"><span class="eyebrow">' +
    name +
    "</span><strong>" +
    esc(value) +
    "</strong><small>" +
    desc +
    "</small></a>";
  const link = (title, desc, url) =>
    '<a href="' +
    dir +
    url +
    '"><b>' +
    title +
    " ↗</b><small>" +
    desc +
    "</small></a>";
  return page(
    nav(token) +
      '<section class="hero row"><div><span class="eyebrow">' +
      (s.mode === "live"
        ? "Verified cloud refresh"
        : s.mode === "snapshot"
          ? "Saved report"
          : "Local rehearsal") +
      "</span>" +
      '<h1>Music rights and funds</h1><p class="details">As of ' +
      esc(s.asOf) +
      " UTC · " +
      (s.mode === "live" ? "Read on " : "Verified on ") +
      when(s.generated) +
      "</p></div>" +
      (busy
        ? "<p>Refresh in progress</p>"
        : canRun && s.reviewBy >= today
          ? post("refresh", "Refresh now", token)
          : "") +
      "</section>" +
      warnings
        .map((w) => '<p class="warn" role="status">' + esc(w) + "</p>")
        .join("") +
      '<div class="cards">' +
      card(
        "Services MRR",
        money(s.mrr),
        "Active signed retainers",
        "workbench.html#Results",
      ) +
      card(
        "Services ARR",
        money(s.arr),
        "Annualized run rate",
        "dashboard.html",
      ) +
      card(
        "Open deals",
        s.deals,
        "Review the next step",
        "workbench.html#Pipeline",
      ) +
      card("Inbox", s.triage, "Inquiries to review", "workbench.html#Inbox") +
      "</div>" +
      '<p class="note">One-time projects and conditional fees are separate. No recurring revenue target is set.</p>' +
      '<h2>Today’s work</h2><div class="paths">' +
      link(
        "Workbench",
        "Review deals, accounts, current signals and next steps.",
        "workbench.html",
      ) +
      link(
        "Scorecard",
        "Compare signed revenue, follow-ups, web activity and paid media.",
        "dashboard.html",
      ) +
      link(
        "Graphed map",
        s.accounts +
          " companies · " +
          s.signals +
          " signals. Inspect each company’s evidence.",
        "graphed-map.html",
      ) +
      link(
        "Studio",
        esc(s.media) + " current videos. Review messages and service examples.",
        "workbench.html#Studio",
      ) +
      (s.social
        ? link(
            "Carousel library",
            "Review slides, captions and downloadable PDFs.",
            "social/index.html",
          )
        : "") +
      (report.assets["Music rights examples.pdf"]
        ? link(
            "Service examples",
            "Twelve worked music rights examples in one PDF.",
            "Music%20rights%20examples.pdf",
          )
        : "") +
      "</div>" +
      '<h2>Source coverage</h2><p class="details">Team CRM and sales CRM read ' +
      when(s.crm[0].at) +
      ". Website events cover the 30 complete UTC days starting " +
      esc(s.web) +
      ". " +
      (s.http ? "Endpoint totals verified." : "Endpoint totals unavailable.") +
      "<br>Reviewed inputs from " +
      when(s.checked) +
      ". Confirm signed deal stages by " +
      esc(s.reviewBy) +
      " UTC.</p>" +
      '<footer><a href="' +
      dir +
      'attention.csv">Follow-ups CSV</a><a href="' +
      dir +
      'campaign-results.csv">Campaign results CSV</a><a href="' +
      dir +
      'workbench.html#Sources">Source details</a><span>Manual refresh · No outreach or ad spend</span></footer>',
  );
}
