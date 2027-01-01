import { z } from "zod";
import {
  accountSchema,
  contactSchema,
  signalSchema,
  type Account,
  type Contact,
  type Signal,
} from "./schema.ts";
import { validate, domain } from "./normalize.ts";

const id = z.coerce.number().int().positive();
const account = z.object({
  id,
  domain: z.string(),
  name: z.string().nullish(),
  country: z.string().nullish(),
  status: z.string().nullish(),
});
const detail = account.extend({
  signals: z.array(
    z.object({
      type: z.string(),
      point: z.string(),
      url: z.string().nullish(),
      occurred_at: z.string(),
    }),
  ),
  contacts: z.array(
    z.object({
      name: z.string().nullish(),
      title: z.string().nullish(),
      email: z.string().nullish(),
      email_status: z.string().nullish(),
      linkedin: z.string().nullish(),
    }),
  ),
});
const types: Record<string, Signal["kind"]> = {
  hiring: "hiring",
  funding: "funding",
  acquisition: "acquisition",
  tech: "technology",
  headcount: "growth",
  news: "news",
  job_change: "executive",
  demo_request: "inquiry",
  email_reply: "reply",
};

// This is the installed TAM Map's read-only team API, separate from the Graphed warehouse and paid tools.
export async function readGraphed(
  origin: string,
  slug: string,
  token: string,
  asOf: string,
  fetcher: typeof fetch = fetch,
) {
  if (
    !/^https:\/\/[a-z0-9-]+\.graphed\.cloud$/.test(origin) ||
    !/^[a-z0-9-]+$/.test(slug) ||
    !token.startsWith("tam_")
  )
    throw Error("Check the TAM Map team API origin, workspace and read key");
  const get = async (path: string) => {
    const r = await fetcher(origin + "/v1/workspaces/" + slug + path, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    if (!r.ok) throw Error("TAM Map team read failed (" + r.status + ")");
    return r.json();
  };
  const accounts: Account[] = [],
    contacts: Contact[] = [],
    signals: Signal[] = [];
  const seen = new Set<number>();
  let count: number | undefined,
    unusable = 0;
  while (count === undefined || seen.size < count) {
    const page = validate(
      z.object({
        total: z.number().int().nonnegative().max(25000),
        rows: z.array(account),
      }),
      await get("/accounts?limit=200&offset=" + seen.size),
      "TAM accounts",
    );
    if (
      (count !== undefined && count !== page.total) ||
      (!page.rows.length && page.total)
    )
      throw Error("TAM changed during import");
    count = page.total;
    for (const row of page.rows) {
      const host = domain(row.domain);
      if (!host || seen.has(row.id)) throw Error("Ambiguous TAM company");
      seen.add(row.id);
      const r = validate(
        detail,
        await get("/accounts/" + row.id),
        "TAM company details",
      );
      if (r.id !== row.id || domain(r.domain) !== host)
        throw Error("TAM identity mismatch");
      const source = origin + "/#/" + slug + "/accounts/" + row.id;
      const status =
        /skip|customer|dnc|lost|hold|disqualif|do.?not|closed|in.touch|contacted|won/i.test(
          r.status || "",
        )
          ? "hold"
          : "research";
      accounts.push(
        validate(
          accountSchema,
          {
            domain: host,
            name: r.name || host,
            source,
            segment: "research",
            checked: asOf,
            status,
            country: r.country || undefined,
            fact: "TAM Map candidate. Validate buyer and business fit.",
          },
          "TAM company",
        ),
      );
      for (const c of r.contacts) {
        const candidate = contactSchema.safeParse({
          name: c.name,
          title: c.title,
          domain: host,
          source,
          checked: asOf,
          profile: c.linkedin?.startsWith("https://") ? c.linkedin : undefined,
          email: c.email_status === "ok" && c.email ? c.email : undefined,
          provider: "graphed",
        });
        if (candidate.success) contacts.push(candidate.data);
        else unusable++;
      }
      for (const s of r.signals) {
        const candidate = signalSchema.safeParse({
          domain: host,
          at: s.occurred_at.slice(0, 10),
          kind: types[s.type] ?? "news",
          fact: s.point,
          source: s.url,
        });
        if (candidate.success) signals.push(candidate.data);
        else unusable++;
      }
    }
  }
  if (seen.size !== count) throw Error("TAM count mismatch");
  return { accounts, contacts, signals, unusable };
}
