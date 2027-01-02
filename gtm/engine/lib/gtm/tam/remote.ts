import type { z } from "zod";
import {
  accountSchema,
  contactSchema,
  signalSchema,
  type Account,
  type Contact,
  type Signal,
} from "../schema.ts";
import { validate } from "../normalize.ts";
import type { detail } from "../schemas/tam.ts";
export { account, detail } from "../schemas/tam.ts";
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

export function importAccount(
  r: z.output<typeof detail>,
  host: string,
  source: string,
  asOf: string,
) {
  const accounts: Account[] = [],
    contacts: Contact[] = [],
    signals: Signal[] = [];
  let unusable = 0;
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
      // A signal can cross midnight between a sender's time zone and the UTC review day.
      at: new Date(s.occurred_at).toISOString().slice(0, 10),
      kind: types[s.type] ?? "news",
      fact: s.point,
      source: s.url,
    });
    if (candidate.success) signals.push(candidate.data);
    else unusable++;
  }
  return { accounts, signals, contacts, unusable };
}
