import { z } from "zod";
export const text = z.string().trim().min(1).max(3000);
export const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/);
export const date = z.iso.date();
export const source = z
  .string()
  .url()
  .max(2000)
  .refine((x) => {
    if (!URL.canParse(x)) return false;
    const u = new URL(x);
    return (
      ["https:", "http:"].includes(u.protocol) && !u.username && !u.password
    );
  });
export const host = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9][a-z0-9-]{0,57}[a-z0-9])$/,
  );
export const money = z.number().int().nonnegative().safe();
export const currency = z.string().regex(/^[A-Z]{3}$/);
export const funnel = z.string().regex(/^F\d{2,3}$/);
export const platform = z.enum([
  "meta",
  "google",
  "linkedin",
  "email",
  "organic",
]);
