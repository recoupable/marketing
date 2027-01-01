import { offlinePage } from "../offlinePage.ts";
import { createHash } from "node:crypto";
import type { researchOrder } from "./accounts.ts";
import type { NativeRow } from "./kit.ts";

type RankedCompany = ReturnType<typeof researchOrder>[number];
// Narrow both sides of the join. The original CRM accounts and the full kit records stay outside the export.
export function companyRow(row: NativeRow, match: RankedCompany, rank: number) {
  if (
    row.domain !== match.a.domain ||
    row.rank !== rank ||
    row.priority !== match.priority ||
    row.heat !== match.heat ||
    row.fit !== match.a.fit ||
    row.name !== match.a.name ||
    row.industry !== match.a.segment ||
    row.tier !== match.a.tier ||
    typeof row.quadrant !== "string"
  )
    throw Error("TAM Map account order mismatch");
  return {
    id: match.a.id,
    domain: row.domain,
    name: row.name,
    segment: row.industry,
    rank: row.rank,
    priority: row.priority,
    fit: row.fit,
    tier: row.tier,
    heat: row.heat,
    quadrant: row.quadrant,
    signals: match.proof.map(({ at, kind, points, source, fact }) => ({
      at,
      kind,
      points,
      source,
      fact,
    })),
  };
}
export function researchMap(
  asOf: string,
  companies: ReturnType<typeof companyRow>[],
) {
  const html = offlinePage(
    "tam",
    { asOf, companies },
    `<header><div class="wrap"><strong class="brand"><b>R</b> recoup <span>/ Graphed</span></strong><a href="workbench.html#Accounts">Private desk ↗</a></div></header>
<main class="wrap">
<div class="eyebrow" id="asof"></div>
<h1>Music rights and funds</h1>
<p>Research priorities from the local Graphed TAM Map. Company fit contributes 55% and recent public signals contribute 45%. Open the private account to review relationships and contact preferences.</p>
<div class="controls"><input id="query" type="search" placeholder="Search company, domain or event" aria-label="Search company, domain or event">
<select id="segment" aria-label="Segment"><option value="">All segments</option><option value="rightsholders">Rightsholders</option><option value="funds">Funds</option></select>
<select id="evidence" aria-label="Recent evidence"><option value="">All companies</option><option value="signal">Recent signal</option><option value="quiet">Needs research</option></select>
<button id="reset">Reset</button></div>
<div class="columns">
<section class="box"><h2>Fit and signal</h2><div id="graph"></div><small>Larger dots group companies with the same scores. Select a dot to narrow the list.</small></section>
<section class="box feature"><div class="eyebrow">Within this view</div><div id="summary" aria-live="polite"></div><p>Only company research appears here. The private desk also considers direct inquiries and replies.</p></section></div>
<section class="box"><div class="between row"><h2>Research queue</h2><button id="clear" hidden>Show all points</button></div>
<div id="list"></div><div class="controls"><button id="prev">Previous</button><small id="range"></small><button id="next">Next</button></div>
</section></main>`,
  );
  return { html, sha256: createHash("sha256").update(html).digest("hex") };
}
