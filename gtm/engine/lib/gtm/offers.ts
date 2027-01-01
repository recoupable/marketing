import { catalogFinance } from "./examples/catalogFinance.ts";
import { copyrights } from "./examples/copyrights.ts";
import { distribution } from "./examples/distribution.ts";
import { recordings } from "./examples/recordings.ts";
import type { Ranked } from "./mapAccounts.ts";

export const offerCodes = [
  "timing",
  "clearance",
  "intake",
  "spike",
  "usage",
  "handoff",
  "aliases",
  "remix",
  "partnership",
  "library",
  "rollout",
  "totals",
] as const;
export type Offer = (typeof offerCodes)[number];
export type Sample = {
  service: string;
  title: string;
  decision: string;
  rows: [string, string, string][];
  result: string;
  owner: string;
  pilot: string;
};
export const offers: Record<Offer, Sample> = {
  ...catalogFinance,
  ...copyrights,
  ...distribution,
  ...recordings,
};

export function chooseOffer(a: Ranked): Offer | undefined {
  const s = a.signal;
  if (!a.music || !s || !a.draftable || !a.buyer) return;
  const text = s.fact.toLowerCase();
  if (s.kind === "acquisition") return "handoff";
  if (/remix|unauthorized sampl/.test(text)) return "remix";
  if (/commercial music library/.test(text)) return "library";
  if (/licens|clearance|\bsync\b/.test(text)) return "clearance";
  if (/writer|songwriter|publishing.*sign/.test(text)) return "intake";
  if (
    a.segment === "funds" &&
    /portfolio (?:operations|review|reporting)|across (?:its |the )?portfolio/.test(
      text,
    )
  )
    return "rollout";
  if (
    /\b(?:inflow|statement|receipt|payment)s?\b.*\b(?:lag|timing|late\b|delay)|\b(?:late|delayed|lagging|overdue)\s+(?:royalty\s+)?(?:inflow|statement|receipt|payment)s?\b/.test(
      text,
    )
  )
    return "timing";
  if (
    /reporting|accounting|royalt(y|ies) (manager|statement|analyst)/.test(text)
  )
    return "totals";
  if (/distribution|partner delivery|partner usage/.test(text)) return "usage";
  if (
    a.segment === "rightsholders" &&
    /\b(?:partnerships?|partnered|partners|partnering|joint venture)\b/.test(
      text,
    )
  )
    return "partnership";
  if (a.segment === "funds" && ["funding", "mandate"].includes(s.kind))
    return "spike";
  if (/new catalog|catalog transfer/.test(text)) return "aliases";
  // Weak news, unrelated hires and social activity warrant research only.
}
