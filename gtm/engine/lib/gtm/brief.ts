import { market } from "./market.ts";
import { pipeline, crosswalk } from "./pipeline.ts";
import { inquiries } from "./inquiries.ts";
import { decisions } from "./decisions.ts";
import { hash } from "./normalize.ts";
import type { Store } from "./storage.ts";
import type { Sources } from "./sources.ts";
import { studio } from "./studio/assets.ts";
import { targets } from "./report/targets.ts";
import { outcomes } from "./report/outcomes.ts";
export async function brief(dir: Store, src: Sources, batch?: unknown) {
  const { health, input, snapshots, data, portfolio } = src;
  const { asOf } = health;
  const { assets, media } = await studio(dir, asOf);
  const bookRaw = pipeline(snapshots, asOf),
    overlap = crosswalk(snapshots);
  const inbox = inquiries(
    snapshots.find((s) => s.kind === "team"),
    src.reviews,
    src.web,
  );
  const { news, researchItems, map, lists, drafts } = targets(dir, src, batch);
  const { book, outside, unmatched } = market(
    dir.has("focus.json") ? dir.get("focus.json") : [],
    snapshots,
    bookRaw,
    map.accounts,
    asOf,
  );
  const { signed, funnel } = outcomes(dir, src, book, inbox);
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
