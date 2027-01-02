import { z } from "zod";

// Apply the same limits both at the provider boundary and when reading saved metrics.
export const formPath = z.enum([
  "/contact",
  "/start-project",
  "/acquisitions/contact",
  "/operations/contact",
  "/royalty-reporting",
]);
export const failureReason = z.enum([
  "validation",
  "network",
  "rejected",
  "timeout",
  "unknown",
]);
export const failureKind = z.enum([
  "rate_limited",
  "access_denied",
  "invalid_request",
  "service_unavailable",
  "unconfirmed_receipt",
  "unexpected_status",
]);
