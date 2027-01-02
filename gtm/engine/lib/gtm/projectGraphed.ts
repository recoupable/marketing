import { companyRow, researchMap } from "./tam/map.ts";
import type { Brief } from "./brief.ts";
import type { Store } from "./storage.ts";
import { kit } from "./tam/kit.ts";
import { insertAccounts, researchOrder } from "./tam/accounts.ts";
// Run in a dedicated process with a trusted, installed TAM Map kit. Never honor an ambient database URL.
export async function projectGraphed(dir: Store, b: Brief, app: string) {
  const { db, view, model, output } = await kit(dir.root, app);
  const ordered = researchOrder(b.map.accounts, model);
  try {
    await db.open();
    const ws = await db.insert("workspaces", {
      slug: "recoup",
      name: "Recoup · Research",
      icp: {
        description:
          "Music rightsholders and music funds only. Choose the service from the buying signal.",
      },
      settings: { dailyEnabled: false },
    });

    const signals = await insertAccounts(db, ws, model, ordered);
    const workspace = await db.workspace(ws);

    const companies: ReturnType<typeof companyRow>[] = [];
    // Verify every page through the same view used by the native interface.
    for (let offset = 0; ; ) {
      const page = await view.listAccounts(workspace, { limit: 5000, offset });
      if (
        page.total !== ordered.length ||
        (!page.rows.length && offset < ordered.length)
      )
        throw Error("TAM Map readback mismatch");
      for (const row of page.rows) {
        const match = ordered[offset++];
        if (!match) throw Error("Unexpected TAM account");
        companies.push(companyRow(row, match, offset));
      }
      if (page.rows.length) {
        const example = await view.accountDetail(workspace, page.rows[0].id);
        if (example?.domain !== page.rows[0].domain)
          throw Error("TAM Map detail mismatch");
      }
      if (offset >= ordered.length) break;
    }
    const contacts = await db.count("SELECT COUNT(*) AS n FROM contacts");
    const jobs = await db.count("SELECT COUNT(*) AS n FROM jobs");
    const credits = await db.spent("ws_id = ?", ws);
    const count = await db.count("SELECT COUNT(*) AS n FROM signals");
    if (count !== signals || contacts || jobs || credits)
      throw Error("TAM Map readback mismatch");
    const { html, sha256 } = researchMap(b.asOf, companies);
    const receipt = {
      sha256,
      asOf: b.asOf,
      version: b.version,
      path: output,
      accounts: ordered.length,
      signals: count,
      contacts,
      jobs,
      credits,
      excluded: b.map.accounts.length - ordered.length,
      hosted: false,
    };
    dir.save("graphed-map.html", html);
    dir.save("graphed-local.json", receipt);
    return receipt;
  } finally {
    await db.close();
  }
}
