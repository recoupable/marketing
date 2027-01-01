import { offlinePage } from "./offlinePage.ts";
import type { Brief } from "./brief.ts";

export function workbench(report: Brief) {
  // Only disclose the selected recipient on an exact, eligible draft. Omit personal match lists, address digests and credentials. Review-version hashes remain.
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
  return offlinePage(
    "workbench",
    display,
    '<header><div class="wrap"><strong class="brand"><b>R</b> recoup <span>/ Growth desk</span></strong><div id="health"></div>' +
      '<button id="export" type="button">Save reviews</button></div><nav aria-label="Workspaces" class="wrap" id="nav"></nav></header>' +
      '<main class="wrap" id="main"></main><dialog id="detail"><button class="close" aria-label="Close" id="close">×</button><section id="body"></section></dialog>',
  );
}
