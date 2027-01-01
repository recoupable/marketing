import { z } from "zod";
import { validate } from "../normalize.ts";
const post = z.object({
  id: z.number().int().positive(),
  date_gmt: z.string(),
  link: z.url(),
  title: z.object({ rendered: z.string().max(1500) }),
});
export type Article = z.output<typeof post>;
export async function* articles(
  host: string,
  start: string,
  end: string,
  fetcher: typeof fetch,
) {
  const seen = new Set<number>();
  let pages = 1,
    total: number | undefined;
  for (let page = 1; page <= pages; page++) {
    const url = new URL("https://" + host + "/wp-json/wp/v2/posts");
    url.search = new URLSearchParams({
      _fields: "id,link,title,date_gmt",
      after: start,
      before: end,
      per_page: "100",
      page: String(page),
      orderby: "date",
      order: "desc",
    }).toString();
    const r = await fetcher(url, {
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok)
      throw Error(
        "News read incomplete on " +
          host +
          " (" +
          r.status +
          "). Previous snapshot retained.",
      );
    const value = (name: string) => {
      const s = r.headers.get(name);
      if (!s || !/^\d+$/.test(s)) throw Error("Missing news coverage");
      return Number(s);
    };
    const next = value("x-wp-totalpages"),
      size = value("x-wp-total");
    if (
      next > 12 ||
      (total !== undefined && (size !== total || next !== pages))
    )
      throw Error("News coverage changed or exceeded the page cap");
    total = size;
    pages = next;
    for (const article of validate(
      z.array(post),
      await r.json(),
      "Published posts",
    )) {
      if (seen.has(article.id))
        throw Error("Overlapping article pages. Retry a clean refresh");
      seen.add(article.id);
      yield article;
    }
  }
  if (seen.size !== total) throw Error("Missing news rows");
}
