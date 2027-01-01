import { mkdtempSync, realpathSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Brief } from "./brief.ts";
import type { Store } from "./storage.ts";
import { hash } from "./normalize.ts";

// Run in a dedicated process with a trusted, installed TAM Map kit. Never honor an ambient database URL.
export async function projectGraphed(dir: Store, b: Brief, app: string) {
  if (
    process.env.DATABASE_URL ||
    !app ||
    !existsSync(join(app, "lib", "views.mjs"))
  )
    throw Error(
      "Set GTM_TAM_APP to the trusted TAM Map application with local dependencies and unset DATABASE_URL.",
    );
  const root = realpathSync(resolve(app));
  const output = mkdtempSync(join(dir.root, "graphed-"));
  process.env.PGLITE_DIR = join(output, "pglite");
  process.env.TAM_DATA = output;
  const load = (file: string) =>
    import(pathToFileURL(join(root, "lib", file + ".mjs")).href);
  const db = await load("db"),
    view = await load("views"),
    model = await load("score");
  const selected = b.map.accounts.filter((a) => !a.suppressed && !a.hold);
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
    const segments = new Map<string, number>();
    for (const segment of new Set(selected.map((a) => a.segment))) {
      const id = await db.insert("segments", {
        ws_id: ws,
        name: segment,
        source: "csv",
        status: "complete",
        found: selected.filter((a) => a.segment === segment).length,
      });
      segments.set(segment, id);
    }
    let rank = 0,
      signals = 0;
    const ordered = selected.sort(
      (x, y) =>
        y.rank - x.rank || y.heat - x.heat || x.domain.localeCompare(y.domain),
    );
    for (const a of ordered) {
      const proof = a.evidence.filter(
        (e) =>
          e.points > 0 &&
          !["inquiry", "reply", "visitor", "engagement", "mandate"].includes(
            e.kind,
          ) &&
          !/(attio\.com|linkedin\.com|graphed\.cloud)$/i.test(
            new URL(e.source).hostname,
          ),
      );
      const heat = Math.min(
        100,
        proof.reduce((n, p) => n + p.points, 0),
      );
      const id = await db.insert("accounts", {
        ws_id: ws,
        domain: a.domain,
        name: a.name,
        status: "RESEARCH",
        company: { industry: a.segment, country: a.country },
        segments: [segments.get(a.segment)],
        fit: a.fit,
        tier: a.tier,
        heat,
        heat_label: model.heatLabel(heat),
        priority: model.priorityOf(a.fit, heat),
        rank: ++rank,
        fit_reasons: a.reasons.map((x) => ({
          label: x.reason,
          points: x.points,
        })),
        heat_reasons: proof.map((s) => ({
          signal_point: s.fact,
          type: s.kind,
          points: s.points,
          url: s.source,
        })),
      });
      for (const e of proof) {
        await db.insert("signals", {
          ws_id: ws,
          account_id: id,
          type: e.kind,
          point: e.fact,
          url: e.source,
          occurred_at: e.at + "T00:00:00Z",
          dedupe: hash([a.id, e.source, e.kind, e.at]),
        });
        signals++;
      }
    }
    const workspace = await db.workspace(ws);
    const page = await view.listAccounts(workspace, { limit: 5000 });
    const example = page.rows.length
      ? await view.accountDetail(workspace, page.rows[0].id)
      : undefined;
    const contacts = await db.count("SELECT COUNT(*) AS n FROM contacts");
    const jobs = await db.count("SELECT COUNT(*) AS n FROM jobs");
    const credits = await db.spent("ws_id = ?", ws);
    const count = await db.count("SELECT COUNT(*) AS n FROM signals");
    if (
      page.total !== selected.length ||
      count !== signals ||
      contacts ||
      jobs ||
      credits ||
      (page.rows.length && example?.domain !== page.rows[0].domain)
    )
      throw Error("TAM Map readback mismatch");
    const receipt = {
      asOf: b.asOf,
      version: b.version,
      path: output,
      accounts: page.total,
      signals: count,
      contacts,
      jobs,
      credits,
      excluded: b.map.accounts.length - selected.length,
      hosted: false,
    };
    dir.save("graphed-local.json", receipt);
    return receipt;
  } finally {
    await db.close();
  }
}
