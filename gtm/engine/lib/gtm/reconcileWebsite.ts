import type { Crm } from "./attio.ts";
import type { WebMetrics } from "./inquirySchema.ts";
import { names } from "./analyticsReader.ts";
import { inconsistentPath } from "./crm/websitePath.ts";
import { hash } from "./normalize.ts";
export function reconcileWebsite(
  metrics: WebMetrics | undefined,
  receipts: Crm["website"],
  entries: Crm["lists"][string],
) {
  if (metrics) {
    const dates = new Set<string>();
    if (
      Date.parse(metrics.query.since) >= Date.parse(metrics.query.until) ||
      new Set(metrics.data.map((e) => e.eventName)).size !==
        metrics.data.length ||
      new Set(metrics.receipts.map((r) => r.id)).size !==
        metrics.receipts.length
    )
      throw Error("Duplicate events, receipt IDs or invalid analytics window");
    const daily = new Map<string, number>();
    for (const d of metrics.byDay || []) {
      const id = d.eventName + d.timestamp.slice(0, 10);
      if (
        !names.includes(d.eventName) ||
        dates.has(id) ||
        Date.parse(d.timestamp) < Date.parse(metrics.query.since) ||
        Date.parse(d.timestamp) >= Date.parse(metrics.query.until)
      )
        throw Error("Duplicate or out-of-window daily metrics");
      dates.add(id);
      daily.set(d.eventName, (daily.get(d.eventName) ?? 0) + d.count);
    }
    if (
      metrics.byDay &&
      names.some(
        (k) =>
          (metrics.data.find((e) => e.eventName === k)?.count ?? 0) !==
          (daily.get(k) ?? 0),
      )
    )
      throw Error("Daily analytics do not reconcile to the window");
  }

  const reconciliation = metrics?.receipts.map((x) => {
    const hits = receipts.filter((n) => n.submission === x.id);
    return {
      lookup: hash(x.id).slice(0, 12),
      path: x.path,
      events: x.count,
      notes: hits.length,
      matched:
        hits.length === 1 &&
        x.count === 1 &&
        !inconsistentPath(hits[0].path, x.path),
      listed: hits.some((n) => entries.some((e) => e.record === n.person)),
    };
  });
  const submitted = metrics?.data.find(
    (e) => e.eventName === "inquiry_submitted",
  )?.count;
  const unaccounted =
    submitted === undefined
      ? null
      : submitted - (metrics?.receipts.reduce((n, r) => n + r.count, 0) ?? 0);
  if (unaccounted !== null && unaccounted < 0)
    throw Error("More receipts than recorded submissions");
  return {
    unaccounted,

    reconciliation,
    web: metrics && {
      query: metrics.query,
      data: metrics.data,
      byDay: metrics.byDay,
      failures: metrics.failures,
      forms: metrics.forms,
      channel: metrics.channel,
    },
  };
}
