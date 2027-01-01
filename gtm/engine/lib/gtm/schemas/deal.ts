import { z } from "zod";
const segment = z.enum(["rightsholders", "funds"]);
export const review = z.strictObject({
  deal: z.string().trim().min(1),
  company: z.string().trim().min(1),
  segment,
  stage: z.string().trim().min(1),
  checked: z.iso.date(),
  evidence: z.string().trim().min(8).max(700),
  offer: z.string().trim().min(4).max(300),
  next: z.string().trim().min(4).max(700),
  interest: z
    .enum(["requested_fees", "asked_for_work", "evaluate", "requalify"])
    .default("requalify"),
  rationale: z.string().trim().min(4).max(700),
  draft: z.string().max(1400).optional(),
});
export type DealReview = z.output<typeof review>;
