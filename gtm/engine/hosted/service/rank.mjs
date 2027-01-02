import assert from "node:assert/strict";
import { researchOrder } from "#gtm/tam/order.ts";
import { companyRow, researchMap } from "#gtm/tam/map.ts";

// Reject addresses regardless of the alphabet used in the mailbox or domain.
// A percent-encoded at sign in a URL can also disclose the address.
function containsAddress(text) {
  return /[^\s@"'<>]+@[^\s@"'<>]+/u.test(
    text.normalize("NFKC").replace(/%40/gi, "@"),
  );
}
// The original local kit persists these rows, queries them back, then calls the
// same renderer. This view needs no database, paid API, contacts or job queue.
// A release must match the private native export byte-for-byte in rehearsal.
export function rank(brief, graphed) {
  const accounts = brief.map.accounts.map((a) => ({
    ...a,
    evidence: a.evidence.filter(
      (e) => !containsAddress(e.fact + " " + e.source),
    ),
  }));
  const rows = researchOrder(accounts, graphed);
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
  assert(!containsAddress(JSON.stringify(companies)));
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
  assert(!containsAddress(JSON.stringify(data.companies)));
  const signals = data.companies.reduce((sum, x) => sum + x.signals.length, 0);
  assert.equal(
    signals,
    rows.reduce((sum, x) => sum + x.proof.length, 0),
  );
  return { html, sha256, accounts: companies.length, signals };
}
