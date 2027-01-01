import { z } from "zod";
import type { Crm } from "./attio.ts";
import { validate, hash } from "./normalize.ts";
const review = z.strictObject({
  note: z.string().min(1),
  market: z.enum(["rightsholders", "funds"]).optional(),
  disposition: z.enum([
    "vendor",
    "likely_spam",
    "test",
    "creator",
    "check_scope",
    "services",
    "build",
    "setup",
    "prior_relationship",
  ]),
  reason: z.string().min(2).max(500),
  checked: z.iso.date(),
  reply: z.string().max(1500).optional(),
});
export const websiteSchema = z.object({
  query: z.object({ since: z.iso.datetime(), until: z.iso.datetime() }),
  data: z.array(
    z.object({
      eventName: z.string(),
      visitors: z.number().int().nonnegative(),
      count: z.number().int().nonnegative(),
    }),
  ),
  receipts: z.array(
    z.object({
      id: z.string().regex(/^[a-f0-9]{64}$/),
      path: z.string().regex(/^\/[a-z0-9/-]*$/i),
      count: z.number().int().positive(),
    }),
  ),
  channel: z
    .array(
      z.object({
        eventName: z.string(),
        utmCampaign: z.string().nullish(),
        count: z.number().int().nonnegative(),
      }),
    )
    .optional(),
  forms: z
    .array(
      z.object({
        path: z.string(),
        eventName: z.string(),
        count: z.number().int().nonnegative(),
        visitors: z.number().int().nonnegative(),
      }),
    )
    .optional(),
  failures: z
    .array(
      z.object({
        "eventData/reason": z.string(),
        detail: z.string().optional(),
        count: z.number().int().nonnegative(),
        visitors: z.number().int().nonnegative().optional(),
      }),
    )
    .optional(),
  byDay: z
    .array(
      z.object({
        timestamp: z.iso.datetime(),
        eventName: z.string(),
        count: z.number().int().nonnegative(),
      }),
    )
    .optional(),
});
export function inquiries(team: Crm | undefined, raw: unknown, web?: unknown) {
  const reviews = validate(z.array(review), raw, "Inquiry reviews");
  if (new Set(reviews.map((r) => r.note)).size !== reviews.length)
    throw Error("Duplicate inquiry review");
  const metrics = web
    ? validate(websiteSchema, web, "Web analytics")
    : undefined;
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
        dates.has(id) ||
        Date.parse(d.timestamp) < Date.parse(metrics.query.since) ||
        Date.parse(d.timestamp) >= Date.parse(metrics.query.until)
      )
        throw Error("Duplicate or out-of-window daily metrics");
      dates.add(id);
      daily.set(d.eventName, (daily.get(d.eventName) ?? 0) + d.count);
    }
    if (
      [...daily].some(
        ([k, v]) =>
          (metrics.data.find((e) => e.eventName === k)?.count ?? 0) !== v,
      )
    )
      throw Error("Daily analytics do not reconcile to the window");
  }
  const receipts = team?.website.filter((x) => x.type === "inquiry") || [];
  const people = new Map(team?.people.map((x) => [x.id, x]));
  const entries = team?.lists.agency_leads || [];
  const queue = receipts
    .map((n) => {
      const p = people.get(n.person),
        r = reviews.find((v) => v.note === n.id);
      const internal =
        p?.emails.some((s) =>
          /@recoupable\.(dev|com)$|@example\.|\.invalid$|[+._-]test\b/i.test(s),
        ) ||
        /\b(test|testing|smoke|codex|probe|fake|synthetic|verification|QA|fixture)\b/i.test(
          p?.name || "",
        );
      const reason = internal
        ? "Internal or test identifier"
        : r?.reason ||
          "Read the original inquiry and verify sender, relevance and history.";
      const disposition = internal ? "test" : r?.disposition || "unreviewed";
      const assigned =
        disposition === "services"
          ? "Sidney"
          : ["build", "setup"].includes(disposition)
            ? "Sweetman"
            : "Triage";
      const onList = entries.some((e) => e.record === n.person);
      const eligible =
        !onList &&
        !!p &&
        !internal &&
        !p.unsubscribed &&
        ["check_scope", "services", "build", "setup", "unreviewed"].includes(
          disposition,
        );
      const seen =
        !!n.submission &&
        !!metrics?.receipts.some((x) => x.id === n.submission);
      const repeat =
        !!n.submission &&
        receipts.some((w) => w.id !== n.id && w.submission === n.submission);
      return {
        id: n.id,
        person: n.person,
        at: n.at.slice(0, 10),
        disposition,
        market: r?.market,
        assigned,
        reason,
        onList,
        seen,
        repeat,
        name: eligible ? p?.name : undefined,
        reply: eligible ? r?.reply : undefined,
        actionable: eligible && !repeat,
        checked: r?.checked,
        tagged: !!(n.first || n.campaign),
        trackedId: n.submission ? hash(n.submission).slice(0, 12) : undefined,
        task: team!.tasks.some((t) => t.linked.includes(n.person)),
        link:
          "https://app.attio.com/" +
          team!.workspace +
          "/person/" +
          n.person +
          "/overview",
      };
    })
    .sort(
      (a, b) =>
        Number(b.actionable) - Number(a.actionable) || b.at.localeCompare(a.at),
    );
  const reconciliation = metrics?.receipts.map((x) => {
    const hits = receipts.filter((n) => n.submission === x.id);
    return {
      lookup: hash(x.id).slice(0, 12),
      path: x.path,
      events: x.count,
      notes: hits.length,
      matched: hits.length === 1 && x.count === 1,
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
    queue,
    unaccounted,
    people: new Set(queue.map((x) => x.person)).size,
    unmatchedReviews: reviews.filter((r) => !queue.some((x) => x.id === r.note))
      .length,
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
