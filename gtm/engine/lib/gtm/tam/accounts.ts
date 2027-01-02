import { hash } from "../normalize.ts";
import type { Database, Model } from "./kit.ts";
import type { researchOrder } from "./order.ts";
export { researchOrder } from "./order.ts";
export async function insertAccounts(
  db: Database,
  ws: number,
  model: Model,
  ordered: ReturnType<typeof researchOrder>,
) {
  const selected = ordered.map((x) => x.a);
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

  for (const { a, heat, proof, priority } of ordered) {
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
      priority,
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
  return signals;
}
