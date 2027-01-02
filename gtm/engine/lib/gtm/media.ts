import { z } from "zod";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import type { Store } from "./storage.ts";
import type { Creative } from "./creative.ts";
import { validate } from "./normalize.ts";

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const manifest = z.array(
  z.strictObject({
    id: z.string().regex(/^[a-z-]+$/),
    version: digest,
    sha256: digest,
    poster: digest,
    renderer: digest,
  }),
);
export async function media(dir: Store, assets: Creative[]) {
  if (!dir.has("media.json")) return [];
  const links = validate(manifest, dir.get("media.json"), "Media manifest");
  if (new Set(links.map((m) => m.id)).size !== links.length)
    throw Error("Duplicate media ID");
  const current = links.filter((m) =>
    assets.some((a) => a.id === m.id && a.version === m.version),
  );
  for (const m of current) {
    for (const [ext, expected] of [
      ["mp4", m.sha256],
      ["png", m.poster],
    ]) {
      const hash = createHash("sha256");
      for await (const bytes of createReadStream(dir.file(m.id + "." + ext)))
        hash.update(bytes);
      if (hash.digest("hex") !== expected)
        throw Error("Media changed. Render again before review.");
    }
  }
  return current;
}
