import { id } from "../schemas/common.ts";
export function touch(raw?: string) {
  if (!raw) return;
  const fields = new Map<string, string>();
  for (const part of raw.split(";")) {
    const [k, v, extra] = part.split("=").map((s) => s.trim());
    if (!k || !v || extra !== undefined || fields.has(k)) return;
    fields.set(k, v);
  }
  const medium = fields.get("medium"),
    source = fields.get("source");
  // Truncated secondary labels should not erase a usable campaign. A truncated
  // source or creative can never be an exact key for campaign credit.
  if (
    ["source", "medium", "campaign", "content"].some((k) =>
      fields.get(k)?.includes("…"),
    )
  )
    return;
  const channel =
    medium === "organic"
      ? "organic"
      : medium === "email"
        ? "email"
        : medium === "paid" &&
            source &&
            ["meta", "linkedin", "google"].includes(source)
          ? source
          : undefined;
  const campaign = fields.get("campaign"),
    creative = fields.get("content");
  if (
    channel &&
    campaign &&
    creative &&
    id.safeParse(campaign).success &&
    id.safeParse(creative).success
  )
    return { channel, campaign, creative, basis: "tracked" as const };
}
