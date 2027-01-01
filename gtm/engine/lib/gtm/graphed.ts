import { z } from "zod";
import { account, detail, importAccount } from "./tam/remote.ts";
import type { Account, Contact, Signal } from "./schema.ts";
import { validate, domain } from "./normalize.ts";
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
      const mapped = importAccount(r, host, source, asOf);
      accounts.push(...mapped.accounts);
      contacts.push(...mapped.contacts);
      signals.push(...mapped.signals);
      unusable += mapped.unusable;
    }
  }
  if (seen.size !== count) throw Error("TAM count mismatch");
  return { accounts, contacts, signals, unusable };
}
