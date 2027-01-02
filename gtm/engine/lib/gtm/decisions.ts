import { z } from "zod";
import { validate } from "./normalize.ts";
import type { Store } from "./storage.ts";

const decision = z.strictObject({
  version: z.string().regex(/^[a-f0-9]{64}$/),
  id: z.string().min(1).max(180),
  reviewer: z.string().trim().min(2).max(100),
  at: z.iso.datetime(),
  state: z.enum(["accepted", "rework", "declined"]),
  note: z.string().max(1500),
});
export type Decision = z.output<typeof decision>;
export type Item = { id: string; version: string };

// Review signifies editorial acceptance only. External delivery has a separate, destination-bound approval.
export function decisions(
  dir: Store,
  items: Item[],
  batch?: unknown,
  now: Date = new Date(),
) {
  const existing = validate(
    z.array(decision),
    dir.has("decisions.json") ? dir.get("decisions.json") : [],
    "Review history",
  );
  const proposed = validate(
    z.array(decision).max(500),
    batch === undefined ? [] : batch,
    "Review decisions",
  );
  const ids = new Set<string>();
  for (const d of proposed) {
    if (
      !items.some((x) => x.id === d.id && x.version === d.version) ||
      ids.has(d.id) ||
      Date.parse(d.at) > now.valueOf() + 60000
    )
      throw Error(
        "A review is repeated, future-dated or for a superseded version",
      );
    ids.add(d.id);
    const prior = existing.filter((x) => x.id === d.id).at(-1);
    if (prior && JSON.stringify(prior) === JSON.stringify(d)) continue;
    if (prior && Date.parse(prior.at) >= Date.parse(d.at))
      throw Error("Newer review exists. Refresh the workbench.");
    existing.push(d);
  }
  const current = items.flatMap((item) => {
    const latest = existing.filter((x) => x.id === item.id).at(-1);
    return latest?.version === item.version ? [latest] : [];
  });
  return {
    current,
    history: existing,
    retired: existing.length - current.length,
  };
}
