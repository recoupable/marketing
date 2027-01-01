import { z } from "zod";
import { validate } from "./normalize.ts";
import { accountSchema, signalSchema, type Account } from "./schema.ts";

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
import { articles } from "./news/feeds.ts";
import { knownNames } from "./news/companies.ts";
import { headlineItem } from "./news/headline.ts";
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
  const names = knownNames(accounts, aliases);
  const start =
    new Date(Date.parse(asOf) - (days - 1) * 86400000 - 1000)
      .toISOString()
      .split(".")[0] + "Z";
  const end =
    new Date(Date.parse(asOf) + 86400000).toISOString().split(".")[0] + "Z";
  const items: News["items"] = [];
  let scanned = 0;
  for (const host of hosts) {
    for await (const article of articles(host, start, end, fetcher)) {
      scanned++;
      const entry = headlineItem(article, host, names, asOf, start);
      if (entry) items.push(entry);
    }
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
