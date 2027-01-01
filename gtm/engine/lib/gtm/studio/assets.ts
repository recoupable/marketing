import { media as loadMedia } from "../media.ts";
import { creative } from "../creative.ts";
import type { Store } from "../storage.ts";
import { z } from "zod";
import { hash } from "../normalize.ts";
export async function studio(dir: Store, asOf: string) {
  const config: unknown = await import(
    new URL("../../../../../lib/config.ts", import.meta.url).href
  );
  const { siteConfig } = z
    .object({
      siteConfig: z.object({ canonicalUrl: z.url({ protocol: /^https$/ }) }),
    })
    .parse(config);
  const concepts = creative(siteConfig.canonicalUrl, asOf);
  const media = await loadMedia(dir, concepts);
  const assets = concepts.map((a) => {
    const movie = media.find((m) => m.id === a.id);
    return {
      ...a,
      reviewVersion: movie
        ? hash([a.version, movie.sha256, movie.poster])
        : a.version,
    };
  });
  return { assets, media };
}
