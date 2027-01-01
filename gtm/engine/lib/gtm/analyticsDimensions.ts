import { z } from "zod";
import { validate } from "./normalize.ts";
const count = z.number().int().nonnegative().safe();
export const metric = z.object({
  eventName: z.string().min(1),
  visitors: count,
  count,
});
export const daily = z.object({
  timestamp: z.iso.datetime(),
  eventName: z.string(),
  visitors: count,
  count,
});
const submission = z.object({
  "eventData/submission_id": z.string().nullish(),
  requestPath: z.string().nullish(),
  count,
});
const failure = z.object({
  "eventData/reason": z.string().nullish(),
  "eventData/failure_kind": z.string().nullish(),
  count,
  visitors: count,
});
const sourceRow = metric.extend({ "eventData/source": z.string().nullish() });
const knownSources = new Set([
  "/contact",
  "/start-project",
  "/acquisitions/contact",
  "/operations/contact",
  "/royalty-reporting",
]);
const reasons = new Set(["validation", "network", "rejected", "timeout"]);
const details = new Set([
  "rate_limited",
  "access_denied",
  "invalid_request",
  "service_unavailable",
  "unconfirmed_receipt",
  "unexpected_status",
]);
export const campaign = metric.extend({ utmCampaign: z.string().nullish() });

export function analyticsDimensions(
  receiptRows: unknown[],
  failureRows: unknown[],
  formRows: unknown[],
) {
  const rows = validate(
    z.array(submission),
    receiptRows,
    "Submission receipts",
  );
  // Preserve the gap as unaccounted events. Never store a path, address or ID from an unexpected format.
  const receipts = rows.flatMap((r) => {
    const id = r["eventData/submission_id"],
      path = r.requestPath;
    return id &&
      /^[a-f0-9]{64}$/.test(id) &&
      path &&
      /^\/[a-z0-9/-]*$/i.test(path)
      ? [{ id, path, count: r.count }]
      : [];
  });

  const failures = validate(
    z.array(failure),
    failureRows,
    "Failed submissions",
  ).map((row) => {
    const reason = row["eventData/reason"] || "",
      detail = row["eventData/failure_kind"] || "";
    return {
      "eventData/reason": reasons.has(reason) ? reason : "unknown",
      detail: reason === "rejected" && details.has(detail) ? detail : undefined,
      count: row.count,
      visitors: row.visitors,
    };
  });

  const forms = validate(
    z.array(sourceRow),
    formRows,
    "Submission sources",
  ).map((row) => ({
    path: knownSources.has(row["eventData/source"] || "")
      ? row["eventData/source"]!
      : "Unknown",
    eventName: row.eventName,
    count: row.count,
    visitors: row.visitors,
  }));

  return { rows, receipts, failures, forms };
}
