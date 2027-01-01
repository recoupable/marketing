import assert from "node:assert/strict";
import { researchOrder } from "#gtm/tam/order.ts";
import { companyRow, researchMap } from "#gtm/tam/map.ts";

// The original local kit persists these rows, queries them back, then calls the
// same renderer. This view needs no database, paid API, contacts or job queue.
// A release must match the private native export byte-for-byte in rehearsal.
export function rank(brief, graphed) {
  const rows = researchOrder(brief.map.accounts, graphed);
  const seen = new Set();
  const companies = rows.map((item, i) => {
    const { a, proof, heat, priority } = item,
      rank = i + 1;
    assert(!seen.has(a.domain) && a.music && !a.hold && !a.suppressed);
    seen.add(a.domain);
    assert.equal(
      heat,
      Math.min(
        100,
        proof.reduce((total, e) => total + e.points, 0),
      ),
    );
    assert.equal(priority, Math.round(0.55 * a.fit + 0.45 * heat));
    const row = {
      name: a.name,
      domain: a.domain,
      industry: a.segment,
      rank,
      priority,
      heat,
      fit: a.fit,
      tier: a.tier,
      quadrant: graphed.quadrant(a.fit, heat),
    };
    return companyRow(row, item, rank);
  });
  const { html, sha256 } = researchMap(brief.asOf, companies);
  const data = JSON.parse(
    html
      .split('<script id="data" type="application/json">')[1]
      .split("</script>")[0],
  );
  assert.equal(data.companies.length, rows.length);
  assert.deepEqual(
    data.companies.map((v) => v.domain),
    rows.map((x) => x.a.domain),
  );
  assert(!/[^\s@"']+@[\w.-]+\.[a-z]{2,}/i.test(html));
  const signals = data.companies.reduce((sum, x) => sum + x.signals.length, 0);
  assert.equal(
    signals,
    rows.reduce((sum, x) => sum + x.proof.length, 0),
  );
  return { html, sha256, accounts: companies.length, signals };
}
