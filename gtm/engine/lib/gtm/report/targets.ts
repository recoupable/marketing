import { outreach } from "../copy.ts";
import { audiences } from "../audiences.ts";
import { mapAccounts } from "../mapAccounts.ts";
import { decisions } from "../decisions.ts";
import { validate } from "../normalize.ts";
import { signalSchema } from "../schema.ts";
import type { Store } from "../storage.ts";
import type { Sources } from "../sources.ts";

export function targets(dir: Store, src: Sources, batch?: unknown) {
  const { input, snapshots, health, data, exclusions } = src;
  const { asOf } = health;
  const news = src.news && {
    ...src.news,
    items: src.news.items.map((item) => ({ ...item, inScope: false })),
  };
  const recent = news?.items || [];
  const scope = new Set(
    [...input.accounts, ...data.accounts]
      .filter((a) => a.segment === "rightsholders" || a.segment === "funds")
      .map((a) => a.domain),
  );
  const researchItems = recent.filter(
    (e) => e.domains.length === 1 && scope.has(e.domains[0]),
  );
  for (const item of researchItems) item.inScope = true;
  const researchReview = decisions(
    dir,
    researchItems,
    Array.isArray(batch)
      ? batch.filter((item) => String(item?.id).startsWith("news-"))
      : undefined,
  );
  const signals = [...input.signals];
  for (const item of researchItems) {
    const saved = researchReview.current.find(
      (v) => v.id === item.id && v.state === "accepted",
    );
    if (!saved) continue;
    if (saved.note.trim().length < 12)
      throw Error("Record a verified fact in the news review note");
    signals.push(
      validate(
        signalSchema,
        {
          domain: item.domains[0],
          at: item.at,
          kind: item.kind,
          source: item.source,
          fact: saved.note,
          verified: true,
          eventId: item.id,
        },
        "Reviewed signal",
      ),
    );
  }
  const map = mapAccounts(
    { ...input, signals },
    data,
    snapshots,
    asOf,
    health.crmCurrent,
    exclusions,
  );
  const lists = audiences(map.accounts, input, asOf, health.crmCurrent);
  const drafts = map.accounts.flatMap((a) => {
    const draft = outreach(a, input);
    return draft
      ? [
          {
            ...draft,
            id: "email-" + a.id,
            checked: a.signal?.at,
            unknowns: a.flags,
          },
        ]
      : [];
  });
  return { news, researchItems, map, lists, drafts };
}
