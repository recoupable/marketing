import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { companyRow, researchMap } from "../lib/gtm/tam/map.ts";
import { researchOrder } from "../lib/gtm/tam/accounts.ts";
import { fixture, today } from "./gtmFixture.ts";

test("a map row must match Graphed, excludes private CRM fields and escapes public text", async (t) => {
  const { b } = await fixture(t);
  const company = b.map.accounts.find((c) => c.draftable)!;
  const publicEvent = {
    ...company.signal!,
    kind: "news" as const,
    points: 10,
    fact: "Catalog </script><script>notCode()</script>",
  };
  const firstParty = {
    ...company.signal!,
    kind: "inquiry" as const,
    fact: "Private inquiry text",
    points: 50,
  };
  const row = researchOrder(
    [{ ...company, evidence: [publicEvent, firstParty] }],
    {
      heatLabel: () => "Cold",
      priorityOf: (fit, heat) => Math.round(0.55 * fit + 0.45 * heat),
    },
  )[0];
  const native = {
    domain: company.domain,
    id: 1,
    fit: company.fit,
    rank: 1,
    priority: row.priority,
    heat: 10,
    tier: company.tier,
    industry: company.segment,
    quadrant: "Warm up",
    name: company.name,
  };
  for (const change of [
    { domain: "other.example" },
    { rank: 2 },
    { priority: 100 },
    { heat: 60 },
    { fit: 0 },
    { tier: "unverified" },
    { industry: "outside" },
    { name: "Renamed" },
  ])
    assert.throws(
      () => companyRow({ ...native, ...change }, row, 1),
      /mismatch/,
    );
  const result = companyRow(native, row, 1);
  assert.equal(result.signals.length, 1);
  const { html, sha256 } = researchMap(today, [result]);
  assert.equal(createHash("sha256").update(html).digest("hex"), sha256);
  assert.doesNotMatch(
    html,
    /Private inquiry text|<script>notCode|june@orchard|June Grove|@demo\.example/,
  );
  assert.ok(!html.includes(company.buyer!.name));
  assert.match(html, /script-src 'sha256-/);
  assert.match(html, /workbench.html#Accounts/);
  assert.equal((html.match(/<script/g) ?? []).length, 2);
});
