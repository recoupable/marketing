import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { Store } from "../storage.ts";

import type { Plan } from "../plan.ts";
export function bodyFor(p: Plan, dir: Store, headers: Record<string, string>) {
  const r = p.request;
  const isMeta = r.action.startsWith("meta-");

  let body: BodyInit;
  if (p.file && isMeta) {
    const bytes = readFileSync(dir.file(p.file));
    if (createHash("sha256").update(bytes).digest("hex") !== p.payload.sha256)
      throw Error("Reviewed media has changed");
    const form = new FormData();
    const video = r.action === "meta-video";
    form.set(
      video ? "source" : "filename",
      new Blob([new Uint8Array(bytes)], {
        type: video ? "video/mp4" : "image/png",
      }),
      p.file,
    );
    body = form;
  } else if (isMeta) {
    body = new URLSearchParams(
      Object.entries(p.payload).map(([k, v]) => [
        k,
        typeof v === "string" ? v : JSON.stringify(v),
      ]),
    );
  } else {
    body = JSON.stringify(p.payload);
    headers["Content-Type"] = "application/json";
    if (r.action === "email") headers["Idempotency-Key"] = "recoup-" + p.key;
  }

  return body;
}
