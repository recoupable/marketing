import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { offlineScript } from "./offlineScript.ts";
import type { Brief } from "./brief.ts";

export function workbench(report: Brief) {
  // Only disclose the selected recipient on an exact, eligible draft. No raw lists, hashes or credentials in HTML.
  const display = {
    ...report,
    map: {
      ...report.map,
      accounts: report.map.accounts.map((a) => ({
        ...a,
        buyer: a.buyer && { name: a.buyer.name, role: a.buyer.role },
        buyers: a.buyers.map((c) => ({
          name: c.name,
          title: c.title,
          role: c.role,
          reason: c.reason,
          source: c.source,
          checked: c.checked,
          verified: !!c.workEmail,
        })),
      })),
    },
    book: report.book.map((s) => ({ ...s, receipts: undefined })),
    drafts: report.drafts.map((d) => ({
      ...d,
      recipient: d.eligible ? d.recipient : undefined,
    })),
    lists: {
      ...report.lists,
      matches: report.lists.matches.map((m) => ({
        channel: m.channel,
        count: m.count,
        version: m.version,
      })),
    },
  };
  const data = JSON.stringify(display)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
  const css = readFileSync(
    new URL("./ui/workbench.css", import.meta.url),
    "utf8",
  );
  // Bundle only checked-in modules into one private scope so the user can
  // open a file URL offline with a strict content hash and no script loader.
  const js = offlineScript();
  const digest = createHash("sha256").update(js).digest("base64");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-" +
    digest +
    "'; style-src 'unsafe-inline'; media-src 'self' file:; img-src 'self' file: data:; base-uri 'none'; form-action 'none'\">" +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer">' +
    "<title>Recoup · Growth desk</title><style>" +
    css +
    "</style><body>" +
    '<header><div class="wrap"><strong class="brand"><b>R</b> recoup <span>/ Growth desk</span></strong><div id="health"></div>' +
    '<button id="export" type="button">Save reviews</button></div><nav aria-label="Workspaces" class="wrap" id="nav"></nav></header>' +
    '<main class="wrap" id="main"></main><dialog id="detail"><button class="close" aria-label="Close" id="close">×</button><section id="body"></section></dialog>' +
    '<aside id="notice" aria-live="polite"></aside><script id="data" type="application/json">' +
    data +
    "</script><script>" +
    js +
    "</script></body></html>"
  );
}
