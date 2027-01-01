import { z } from "zod";
const day = z.iso.date();
const money = z.number().int().positive().safe();
export const item = z
  .strictObject({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/),
    deal: z.string().min(1),
    line: z.string().trim().min(2),
    kind: z.enum(["retainer", "fixed", "one-time"]),
    signed: day,
    starts: day,
    ends: day.optional(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    amount: money,
    conditional: z.number().int().nonnegative().safe().default(0),
    source: z.string().trim().min(6).max(400),
    terms: z.string().trim().min(8).max(900),
    checked: day,
  })
  .refine((r) => r.kind !== "fixed" || !!r.ends)
  .refine((r) => !r.ends || r.ends >= r.starts)
  .refine(
    (r) =>
      r.conditional <= r.amount && (!r.conditional || r.kind !== "retainer"),
  )
  .refine((r) => r.checked >= r.signed);
export type Agreement = z.output<typeof item>;

export function total(rows: Agreement[]) {
  const sum = rows.reduce((n, row) => n + row.amount, 0);
  if (!Number.isSafeInteger(sum))
    throw Error("Agreement total outside supported range");
  return sum;
}
export function annualRate(mrr: number) {
  const annual = mrr * 12;
  if (!Number.isSafeInteger(annual))
    throw Error("Agreement total outside supported range");
  return annual;
}
const latest = (x: string, y: string) => (x > y ? x : y);
export const active = (r: Agreement, date: string) =>
  latest(r.signed, r.starts) <= date && (!r.ends || date <= r.ends);
export const monthly = (r: Agreement) => r.kind === "retainer";
