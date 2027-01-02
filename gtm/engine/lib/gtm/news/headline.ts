import { z } from "zod";
import { hash } from "../normalize.ts";
import type { Signal } from "../schema.ts";
import { words } from "./companies.ts";
import type { Article } from "./feeds.ts";
import type { News } from "../press.ts";
const rules: [Signal["kind"], RegExp][] = [
  ["acquisition", /\b(acqui\w*|buys?|bought|takeover|merg\w*|sells?)\b/i],
  [
    "funding",
    /\b(funding|raises?|financ\w*|credit facility|invest\w*|capital|securitiz\w*)\b/i,
  ],
  [
    "executive",
    /\b(promot\w*|appoint\w*|names?|elevate\w*|leadership|president|chief|ceo|coo)\b/i,
  ],
  [
    "technology",
    /\b(workflow|licensing technolog\w*|automati\w*|artificial intelligence)\b/i,
  ],
  [
    "growth",
    /\b(signs?|publishing|partnership|agreement|expands?|joint venture|launches|catalog\w*|distribution deal|new market)\b/i,
  ],
];
export function headlineItem(
  article: Article,
  host: News["items"][number]["publisher"],
  names: Map<string, Set<string>>,
  asOf: string,
  start: string,
) {
  const u = new URL(article.link);
  if (
    u.protocol !== "https:" ||
    u.hostname.replace(/^www\./, "") !== host.replace(/^www\./, "") ||
    u.username ||
    u.password ||
    u.port
  )
    return;
  const at = article.date_gmt.slice(0, 10);
  if (
    !z.iso.date().safeParse(at).success ||
    at > asOf ||
    Date.parse(at) <= Date.parse(start)
  )
    return;
  const headline = article.title.rendered
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|#0*38);/g, "&")
    .replaceAll("&#8230;", "…")
    .replace(/&#(?:8220|8221);/g, "“")
    .replace(/&#(?:8211|8212);/g, "–")
    .replace(/&#(8217|039|39);/g, "’")
    .replace(/\s+/g, " ")
    .trim();
  const rule = rules.find(([, pattern]) => pattern.test(headline));
  if (
    !rule ||
    /obituary|passes away|passing of|dies|death of|in memoriam/i.test(headline)
  )
    return;
  const text = words(headline);
  const domains = [
    ...new Set(
      [...names].flatMap(([term, group]) =>
        text.includes(term) ? [...group] : [],
      ),
    ),
  ].sort();
  const item = {
    headline,
    domains,
    at,
    kind: rule[0],
    source: u.href,
    publisher: host,
  };
  return {
    ...item,
    id: "news-" + hash([host, article.id]).slice(0, 20),
    version: hash(item),
  };
}
