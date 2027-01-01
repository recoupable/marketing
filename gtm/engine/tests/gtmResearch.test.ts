import assert from "node:assert/strict";
import test from "node:test";
import { fixture } from "./gtmFixture.ts";
import { chooseOffer } from "../lib/gtm/offers.ts";
import { researchOrder } from "../lib/gtm/tam/accounts.ts";
import type { Ranked } from "../lib/gtm/mapAccounts.ts";

test("one verified buying signal selects a useful example, weak mentions stay in research", async (t) => {
  const { b } = await fixture(t);
  const account = b.map.accounts.find((a) => a.draftable)!;
  const signal = { ...account.signal!, kind: "news" as const };
  const pick = (fact: string, segment: Ranked["segment"] = "rightsholders") =>
    chooseOffer({ ...account, segment, signal: { ...signal, fact } });
  assert.equal(pick("New artist partnership"), "partnership");
  assert.equal(pick("The label partnered with an artist team"), "partnership");
  assert.equal(pick("They licensed a partnership catalog"), "clearance");
  assert.equal(pick("New sync."), "clearance");
  assert.equal(pick("Hiring for sync"), "clearance");
  assert.equal(pick("Offer async tools"), undefined);
  assert.equal(pick("New portfolio reporting", "funds"), "rollout");
  for (const fact of [
    "Royalty payments delayed",
    "Late payments",
    "Delayed receipts",
    "Overdue royalty statements",
  ])
    assert.equal(pick(fact, "funds"), "timing");
  assert.equal(pick("A new board member"), undefined);
  assert.equal(chooseOffer({ ...account, draftable: false }), undefined);
});
test("Graphed ranking uses only the visible research and a deterministic domain tie-breaker", async (t) => {
  const { b } = await fixture(t);
  const account = b.map.accounts.find((a) => a.draftable)!;
  const news = { ...account.signal!, kind: "news" as const, points: 10 };
  const hidden = {
    ...account,
    domain: "hidden.example",
    rank: 100,
    heat: 100,
    evidence: [
      { ...news, points: 50, kind: "inquiry" as const },
      { ...news, points: 20, kind: "reply" as const },
      { ...news, source: "https://app.attio.com/team" },
      { ...news, source: "https://example.graphed.cloud./evidence" },
      { ...news, source: "https://linkedin.com/profile" },
      { ...news, source: "https://news.example/article#private" },
      { ...news, source: "https://news.example/article?detail=private" },
    ],
  };
  const visible = {
    ...account,
    domain: "visible.example",
    rank: 1,
    heat: 10,
    evidence: [news],
  };
  const result = researchOrder(
    [
      hidden,
      visible,
      { ...hidden, domain: "a.example" },
      { ...visible, suppressed: true },
      { ...hidden, hold: true },
    ],
    {
      priorityOf: (fit, heat) => Math.round(0.55 * fit + 0.45 * heat),
      heatLabel: () => "",
    },
  );
  assert.deepEqual(
    result.map((r) => [r.a.domain, r.heat, r.proof.length]),
    [
      ["visible.example", 10, 1],
      ["a.example", 0, 0],
      ["hidden.example", 0, 0],
    ],
  );
  assert.ok(result[0].priority > result[1].priority);
});
