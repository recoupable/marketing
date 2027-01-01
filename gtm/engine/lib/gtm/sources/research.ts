import { z } from "zod";
import { readGraphed } from "../graphed.ts";
import { watchlist } from "../watchlist.ts";
import { validate, fresh } from "../normalize.ts";
import { accountSchema, contactSchema, signalSchema } from "../schema.ts";
import type { ReadContext } from "./context.ts";
const hiringSchema = z.object({
  asOf: z.iso.date(),
  signals: z.array(signalSchema),
  added: z.number(),
  removed: z.number(),
  boards: z.number(),
});
const tamSchema = z.object({
  asOf: z.iso.date(),
  accounts: z.array(accountSchema),
  signals: z.array(signalSchema),
  contacts: z.array(contactSchema),
  unusable: z.number(),
});
export async function collectSignals({
  flags,
  dir,
  asOf,
  need,
  input,
  get,
  staged,
}: ReadContext) {
  if (flags.graphed)
    staged.set("tam.json", {
      asOf,
      ...(await readGraphed(
        need("GTM_TAM_ORIGIN"),
        need("GTM_TAM_WORKSPACE"),
        need("GTM_TAM_TOKEN"),
        asOf,
      )),
    });
  const tam =
    get("tam.json") !== undefined
      ? validate(tamSchema, get("tam.json"), "TAM cache")
      : undefined;
  if (tam) {
    input.accounts.push(...tam.accounts);
    input.contacts.push(...tam.contacts);
    input.signals.push(...tam.signals);
  }
  const previous = dir.has("hiring.json")
    ? validate(hiringSchema, dir.get("hiring.json"), "Hiring cache")
    : undefined;
  if (flags.jobs)
    staged.set(
      "hiring.json",
      await watchlist(dir.get("watchlist.json"), asOf, previous?.signals),
    );
  const jobs = validate(hiringSchema.optional(), get("hiring.json"), "Hiring");
  if (jobs)
    input.signals.push(
      ...jobs.signals.map((s) => ({
        ...s,
        verified: s.verified && fresh(asOf, jobs.asOf, 7),
      })),
    );
  if (dir.has("enriched.json"))
    input.contacts.push(
      ...validate(
        z.array(contactSchema),
        dir.get("enriched.json"),
        "Reviewed work addresses",
      ),
    );
  return { tam, jobs };
}
