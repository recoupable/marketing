import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import { host as hostname } from "./schemas/common.ts";

export const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export const key = (s: string) =>
  s.trim().toLowerCase().normalize("NFKC").replace(/\s+/g, " ");
export const day = (asOf: string, date: string) =>
  Math.floor((Date.parse(asOf) - Date.parse(date.slice(0, 10))) / 86_400_000);
export const fresh = (asOf: string, date: string | undefined, days: number) =>
  !!date && day(asOf, date) >= 0 && day(asOf, date) <= days;
export function domain(value: string | null | undefined): string | undefined {
  if (!value || /[\s,;@]/.test(value)) return;
  try {
    const u = new URL(value.includes("://") ? value : "https://" + value);
    const h = u.hostname
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.$/, "");
    if (
      !/^https?:$/.test(u.protocol) ||
      !hostname.safeParse(h).success ||
      u.port ||
      /^(linkedin\.com|instagram\.com|facebook\.com|linktr\.ee|x\.com|gmail\.com|hotmail\.com|outlook\.com|yahoo\.com|icloud\.com)$/.test(
        h,
      )
    )
      return;
    return h;
  } catch {
    return;
  }
}
export function rows(csv: string, fields: string[]): Record<string, string>[] {
  return parse(csv, {
    bom: true,
    skip_empty_lines: true,
    trim: true,
    max_record_size: 100000,
    columns: (header: string[]) => {
      if (
        new Set(header).size !== header.length ||
        fields.some((f) => !header.includes(f))
      )
        throw Error("CSV schema changed. Check the required columns.");
      return header;
    },
  });
}
export function csv(records: unknown[][]) {
  return (
    records
      .map((r) =>
        r
          .map((value) => {
            const s = String(value ?? "").replaceAll('"', '""');
            const numeric = typeof value === "number" && Number.isFinite(value);
            const guard = !numeric && /^\s*[=+@-]|^[\t\r\n]/.test(s);
            return '"' + (guard ? "'" : "") + s + '"';
          })
          .join(","),
      )
      .join("\r\n") + "\r\n"
  );
}
export function validate<T>(
  schema: z.ZodType<T>,
  value: unknown,
  context: string,
): T {
  const result = schema.safeParse(value);
  if (!result.success)
    throw Error(
      context +
        " failed validation at " +
        result.error.issues
          .slice(0, 5)
          .map((i) => i.path.join(".") || "root")
          .join(", "),
    );
  return result.data;
}
