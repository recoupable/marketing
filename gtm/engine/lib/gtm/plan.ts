import { hash, validate } from "./normalize.ts";
import { requestSchema, type Receipt } from "./operations.ts";
import { planningContext } from "./planning/context.ts";
import type { Brief } from "./brief.ts";
import type { Sources } from "./sources.ts";
import { prepare } from "./planning/prepare.ts";
// A plan is recomputed from current facts on apply. Never execute JSON, URLs or recipient lists supplied by a review file.
export function plan(
  raw: unknown,
  b: Brief,
  src: Sources,
  log: Receipt[],
  now = new Date(),
) {
  const req = validate(requestSchema, raw, "Requested operation");

  const inputs = planningContext(b, src, log, now);
  const { requireCheck, blockers, context } = inputs;
  requireCheck(
    !b.health.demo,
    "Demo workspaces cannot perform live operations",
  );
  requireCheck(
    b.asOf === now.toISOString().slice(0, 10),
    "Build with the current UTC date",
  );
  if (!["meta-pause"].includes(req.action))
    requireCheck(
      b.health.crmCurrent,
      "Refresh both CRM sources and exclusions",
    );

  const {
    target,
    destination,
    tag,
    method = "POST",
    file = "",
    content = "",
    payload,
  } = prepare(req, inputs);
  const idempotency = hash([req.action, target, tag]);
  requireCheck(
    !log.some(
      (r) => r.key === idempotency && r.state !== "confirmed_no_effect",
    ),
    "Already attempted. Reconcile the provider receipt before doing anything else.",
  );
  const operation = {
    request: req,
    asOf: b.asOf,
    destination,
    target,
    tag,
    method,
    file,
    payload,
    content,
    context,
    key: idempotency,
  };
  return { ...operation, blockers, version: hash(operation) };
}
export type Plan = ReturnType<typeof plan>;
