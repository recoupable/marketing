import { z } from "zod";
import { hash, key, validate } from "./normalize.ts";
import {
  accountSchema,
  signalSchema,
  type Signal,
  type Account,
} from "./schema.ts";

// These are public WordPress post indexes. Never fetch URLs suggested by scraped data or a reviewer.
const publishers = [
  "www.wmg.com",
  "musicbird.com",
  "reservoir-media.com",
  "www.musicbusinessworldwide.com",
] as const;
const spec = z.strictObject({
  hosts: z.array(z.enum(publishers)).min(1),
  days: z.number().int().min(1).max(90).default(45),
  aliases: z
    .array(
      z.strictObject({
        domain: accountSchema.shape.domain,
        terms: z.array(z.string().trim().min(3).max(90)).min(1),
      }),
    )
    .default([]),
});
const post = z.object({
  id: z.number().int().positive(),
  date_gmt: z.string(),
  link: z.url(),
  title: z.object({ rendered: z.string().max(1500) }),
});
const words = (s: string) =>
  " " +
  key(s)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim() +
  " ";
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
const candidate = z.object({
  id: z.string(),
  version: z.string(),
  headline: z.string(),
  source: z.url(),
  at: z.iso.date(),
  kind: signalSchema.shape.kind,
  domains: z.array(accountSchema.shape.domain),
  publisher: z.enum(publishers),
});
export const pressSchema = z.object({
  asOf: z.iso.date(),
  scanned: z.number().int().nonnegative(),
  publishers: z.number().int().positive(),
  items: z.array(candidate),
});
export type News = z.output<typeof pressSchema>;

export async function press(
  config: unknown,
  accounts: Account[],
  asOf: string,
  fetcher: typeof fetch = fetch,
): Promise<News> {
  const { hosts, days, aliases } = validate(
    spec,
    config,
    "Press configuration",
  );
  if (new Set(hosts).size !== hosts.length) throw Error("Repeated news feed");
  const names = new Map<string, Set<string>>();
  function register(domain: string, name: string) {
    const plain = words(name);
    if (
      plain.trim().length < 3 ||
      [
        "music",
        "distribution",
        "records",
        "partners",
        "media",
        "artist",
        "publishing",
        "rights",
        "sound",
        "label",
      ].includes(plain.trim())
    )
      return;
    const domains = names.get(plain) || new Set<string>();
    domains.add(domain);
    names.set(plain, domains);
  }
  for (const a of accounts) register(a.domain, a.name);
  for (const a of aliases) {
    if (!accounts.some((x) => x.domain === a.domain))
      throw Error("News alias needs a researched company");
    for (const term of a.terms) register(a.domain, term);
  }
  const start =
    new Date(Date.parse(asOf) - (days - 1) * 86400000 - 1000)
      .toISOString()
      .split(".")[0] + "Z";
  const end =
    new Date(Date.parse(asOf) + 86400000).toISOString().split(".")[0] + "Z";
  const items: News["items"] = [];
  let scanned = 0;
  for (const host of hosts) {
    const seen = new Set<number>();
    let pages = 1,
      total: number | undefined;
    for (let page = 1; page <= pages; page++) {
      const url = new URL("https://" + host + "/wp-json/wp/v2/posts");
      url.search = new URLSearchParams({
        _fields: "id,link,title,date_gmt",
        after: start,
        before: end,
        per_page: "100",
        page: String(page),
        orderby: "date",
        order: "desc",
      }).toString();
      const r = await fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok)
        throw Error(
          "News read incomplete on " +
            host +
            " (" +
            r.status +
            "). Previous snapshot retained.",
        );
      const value = (name: string) => {
        const s = r.headers.get(name);
        if (!s || !/^\d+$/.test(s)) throw Error("Missing news coverage");
        return Number(s);
      };
      const next = value("x-wp-totalpages"),
        size = value("x-wp-total");
      if (
        next > 12 ||
        (total !== undefined && (size !== total || next !== pages))
      )
        throw Error("News coverage changed or exceeded the page cap");
      total = size;
      pages = next;
      for (const article of validate(
        z.array(post),
        await r.json(),
        "Published posts",
      )) {
        if (seen.has(article.id))
          throw Error("Overlapping article pages. Retry a clean refresh");
        seen.add(article.id);
        scanned++;
        const u = new URL(article.link);
        if (
          u.protocol !== "https:" ||
          u.hostname.replace(/^www\./, "") !== host.replace(/^www\./, "") ||
          u.username ||
          u.password ||
          u.port
        )
          continue;
        const at = article.date_gmt.slice(0, 10);
        if (at > asOf || Date.parse(at) <= Date.parse(start)) continue;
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
          /obituary|passes away|passing of|dies|death of|in memoriam/i.test(
            headline,
          )
        )
          continue;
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
        items.push({
          ...item,
          id: "news-" + hash([host, article.id]).slice(0, 20),
          version: hash(item),
        });
      }
    }
    if (seen.size !== total) throw Error("Missing news rows");
  }
  return validate(
    pressSchema,
    {
      asOf,
      publishers: hosts.length,
      scanned,
      items: items.sort(
        (a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id),
      ),
    },
    "News candidates",
  );
}
