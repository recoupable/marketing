import { z } from "zod";
import { validate } from "./normalize.ts";
import { accountSchema, signalSchema, type Signal } from "./schema.ts";

const board = z.strictObject({
  domain: accountSchema.shape.domain,
  board: z.string().regex(/^[a-z0-9_-]{1,100}$/i),
  employer: z.string().trim().min(1),
  terms: z.array(z.string().trim().min(3).max(60)).min(1),
  verifiedOn: z.iso.date(),
});
const jobs = z.object({
  jobs: z.array(
    z.object({
      id: z.number().int(),
      title: z.string(),
      absolute_url: z.string(),
      first_published: z.string().nullish(),
    }),
  ),
});

// Fetch only operator-mapped public boards. Updated_at is not a new hiring event.
export async function watchlist(
  input: unknown,
  asOf: string,
  previous: Signal[] = [],
  fetcher: typeof fetch = fetch,
) {
  const boards = validate(z.array(board).max(100), input, "Hiring watchlist");
  const signals: Signal[] = [];
  const seen = new Set<string>();
  if (new Set(boards.map((b) => b.board)).size !== boards.length)
    throw Error("A hiring board may map to only one account");
  for (const b of boards) {
    const response = await fetcher(
      "https://boards-api.greenhouse.io/v1/boards/" + b.board + "/jobs",
      { redirect: "error", signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok)
      throw Error(
        "Hiring board " +
          b.board +
          " failed (" +
          response.status +
          "). Previous snapshot retained.",
      );
    const data = validate(jobs, await response.json(), "Job posting");
    for (const j of data.jobs) {
      if (
        !j.first_published ||
        !b.terms.some((t) => j.title.toLowerCase().includes(t.toLowerCase())) ||
        /talent pool|internship|talent community/i.test(j.title)
      )
        continue;
      const u = new URL(j.absolute_url),
        eventId = "greenhouse-" + b.board + "-" + j.id;
      if (seen.has(eventId)) continue;
      seen.add(eventId);
      const verified =
        /^(job-boards|boards)\.greenhouse\.io$/.test(u.hostname) &&
        u.protocol === "https:" &&
        u.pathname === "/" + b.board + "/jobs/" + j.id &&
        Date.parse(asOf) >= Date.parse(b.verifiedOn) &&
        Date.parse(asOf) - Date.parse(b.verifiedOn) <= 30 * 86400000;
      signals.push(
        validate(
          signalSchema,
          {
            domain: b.domain,
            kind: "hiring",
            eventId,
            at: j.first_published.slice(0, 10),
            source: u.origin + u.pathname,
            fact:
              b.employer +
              " listed a " +
              j.title.trim().replace(/\s+/g, " ") +
              " role.",
            verified,
          },
          "Hiring evidence",
        ),
      );
    }
  }
  const old = new Set(previous.map((s) => s.eventId));
  return {
    asOf,
    boards: boards.length,
    signals,
    added: signals.filter((s) => !old.has(s.eventId)).length,
    removed: previous.filter((s) => s.eventId && !seen.has(s.eventId)).length,
  };
}
