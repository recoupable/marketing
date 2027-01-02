import { hash } from "../normalize.ts";
import type { Brief } from "../brief.ts";
import type { Sources } from "../sources.ts";
import type { Receipt, Request } from "../operations.ts";
export type Action<K extends Request["action"]> = Extract<
  Request,
  { action: K }
>;
export type Prepared = {
  target: string;
  tag: string;
  destination: string;
  method?: string;
  file?: string;
  payload: Record<string, unknown>;
  content?: string;
};
export function planningContext(
  b: Brief,
  src: Sources,
  log: Receipt[],
  now: Date,
) {
  const blockers: string[] = [];
  const requireCheck = (ok: unknown, message: string) => {
    if (!ok) blockers.push(message);
  };

  const context: Record<string, string> = {};
  const prior = (type: string, who: string, version?: string) =>
    log
      .filter(
        (r) =>
          r.action === type &&
          r.target === who &&
          r.state === "accepted" &&
          (!version || r.content === version),
      )
      .at(-1);
  function accepted(id: string, version: string) {
    const decision = b.reviews.find(
      (d) => d.id === id && d.version === version && d.state === "accepted",
    );
    requireCheck(decision, "Review the exact version of " + id + " first");
    if (decision) context["review-" + id] = hash(decision);
  }

  return { b, src, log, now, context, blockers, requireCheck, accepted, prior };
}
export type Planning = ReturnType<typeof planningContext>;
