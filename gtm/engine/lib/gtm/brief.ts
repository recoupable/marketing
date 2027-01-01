import { market } from "./market.ts";
import { revenue } from "./revenue.ts";
import { media as loadMedia } from "./media.ts";
import { creative } from "./creative.ts";
import { outreach } from "./copy.ts";
import { audiences } from "./audiences.ts";
import { mapAccounts } from "./mapAccounts.ts";
import { pipeline, crosswalk } from "./pipeline.ts";
import { inquiries } from "./inquiries.ts";
import { attribution } from "./attribution.ts";
import { journeys } from "./journeys.ts";
import { decisions } from "./decisions.ts";
import { validate, hash } from "./normalize.ts";
import { eventSchema, performanceSchema, signalSchema } from "./schema.ts";
import type { Store } from "./storage.ts";
import type { Sources } from "./sources.ts";
import { z } from "zod";

export async function brief(dir: Store, src: Sources, batch?: unknown) {
  const { health, input, snapshots, data, exclusions, portfolio } = src;
  const { asOf } = health;
  const { siteConfig } = await import(
    new URL("../../../../lib/config.ts", import.meta.url).href
  );
  const concepts = creative(siteConfig.canonicalUrl, asOf);
  const media = await loadMedia(dir, concepts);
  const assets = concepts.map((a) => {
    const movie = media.find((m) => m.id === a.id);
    return {
      ...a,
      reviewVersion: movie
        ? hash([a.version, movie.sha256, movie.poster])
        : a.version,
    };
  });
  const bookRaw = pipeline(snapshots, asOf),
    overlap = crosswalk(snapshots);
  const inbox = inquiries(
    snapshots.find((s) => s.kind === "team"),
    src.reviews,
    src.web,
  );
  const news = src.news && {
    ...src.news,
    items: src.news.items.map((item) => ({ ...item, inScope: false })),
  };
  const recent = news?.items || [];
  const scope = new Set(
    [...input.accounts, ...data.accounts]
      .filter((a) => a.segment === "rightsholders" || a.segment === "funds")
      .map((a) => a.domain),
  );
  const researchItems = recent.filter(
    (e) => e.domains.length === 1 && scope.has(e.domains[0]),
  );
  for (const item of researchItems) item.inScope = true;
  const researchReview = decisions(
    dir,
    researchItems,
    Array.isArray(batch)
      ? batch.filter((item) => String(item?.id).startsWith("news-"))
      : undefined,
  );
  const signals = [...input.signals];
  for (const item of researchItems) {
    const saved = researchReview.current.find(
      (v) => v.id === item.id && v.state === "accepted",
    );
    if (!saved) continue;
    if (saved.note.trim().length < 12)
      throw Error("Record a verified fact in the news review note");
    signals.push(
      validate(
        signalSchema,
        {
          domain: item.domains[0],
          at: item.at,
          kind: item.kind,
          source: item.source,
          fact: saved.note,
          verified: true,
          eventId: item.id,
        },
        "Reviewed signal",
      ),
    );
  }
  const map = mapAccounts(
    { ...input, signals },
    data,
    snapshots,
    asOf,
    health.crmCurrent,
    exclusions,
  );
  const { book, outside, unmatched } = market(
    dir.has("focus.json") ? dir.get("focus.json") : [],
    snapshots,
    bookRaw,
    map.accounts,
    asOf,
  );
  const lists = audiences(map.accounts, input, asOf, health.crmCurrent);
  const drafts = map.accounts.flatMap((a) => {
    const draft = outreach(a, input);
    return draft
      ? [
          {
            ...draft,
            id: "email-" + a.id,
            checked: a.signal?.at,
            unknowns: a.flags,
          },
        ]
      : [];
  });
  const links = journeys(
    dir.has("journeys.json") ? dir.get("journeys.json") : [],
    snapshots,
    inbox,
    asOf,
  );
  const payments = validate(
    z.array(eventSchema),
    src.staged.get("payments.json") ??
      (dir.has("payments.json") ? dir.get("payments.json") : []),
    "Receipts",
  );
  const insights = validate(
    z.array(performanceSchema),
    src.staged.get("insights.json") ??
      (dir.has("insights.json") ? dir.get("insights.json") : []),
    "Ad data",
  );
  const attributed = attribution(
    [...input.events, ...links, ...payments],
    [...input.performance, ...insights],
    asOf,
  );
  const services = revenue(
    dir.has("agreements.json") ? dir.get("agreements.json") : [],
    asOf,
    book,
    attributed,
    input.goal,
  );
  const { campaigns, ...signed } = services;
  const funnel = { ...attributed, campaigns };
  const items = [
    ...researchItems,
    ...drafts,
    ...assets.map((a) => ({ id: a.id, version: a.reviewVersion })),
    { id: "company-list", version: lists.companyVersion },
    ...lists.matches.map((m) => ({
      id: "match-" + m.channel,
      version: m.version,
    })),
  ];
  const reviews = decisions(dir, items, batch);
  if (batch !== undefined) src.staged.set("decisions.json", reviews.history);
  const sales = book.flatMap((s) => s.deals.filter((d) => d.open));
  const agency = book.flatMap((s) => s.agency.filter((d) => d.open));
  const counts = {
    domains: map.accounts.length,
    signal: map.accounts.filter((a) => a.heat > 0).length,
    held: map.accounts.filter((a) => a.suppressed || a.hold).length,
    checkOwner: map.accounts.filter(
      (a) => a.needsOwner && !a.hold && !a.suppressed,
    ).length,
    ready: map.accounts.filter((a) => a.ready).length,
    verified: map.accounts.filter((a) => a.buyer).length,
    drafts: drafts.length,
    eligible: drafts.filter((d) => d.eligible).length,
    creative: assets.length,
    companies: lists.selected.length,
    sales: sales.length,
    needsNextStep: sales.filter((d) => d.attention !== "Scheduled").length,
    related: sales.filter((d) => d.related.length).length,
    agency: agency.length,
    triage: inbox.queue.filter((r) => r.needsReview).length,
  };
  const report = {
    asOf,
    health,
    counts,
    posts: src.posts,
    priority: input.priority,
    signed,
    outside,
    unmatched,
    news,
    portfolio,
    book,
    overlap,
    inbox,
    map,
    coverage: {
      imported: data.imported,
      unresolved: data.unresolved.length,
      links: data.links.length,
    },
    drafts,
    assets,
    media,
    lists,
    funnel,
    reviews: reviews.current,
    retired: reviews.retired,
  };
  return { ...report, version: hash(report) };
}
export type Brief = Awaited<ReturnType<typeof brief>>;
