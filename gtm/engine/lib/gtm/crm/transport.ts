import { z } from "zod";
import { validate } from "../normalize.ts";
// Only query endpoints use POST. Reject redirects and partial or repeating pages before saving a new snapshot.
export function attioClient(
  workspace: string,
  token: string,
  kind: "team" | "sales",
  fetcher: typeof fetch = fetch,
) {
  if (!token || !workspace.match(/^[a-z0-9-]+$/))
    throw Error("Expected an Attio workspace and its read credential");
  async function query(
    path: string,
    body?: Record<string, unknown>,
  ): Promise<unknown> {
    if (body && !path.endsWith("/query"))
      throw Error("Only Attio queries are supported");
    for (let i = 0; i < 3; i++) {
      const response = await fetcher("https://api.attio.com/v2/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body && JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(45_000),
      });
      if ([429, 502, 503, 504].includes(response.status) && i < 2) {
        const pause = Number(response.headers.get("retry-after") ?? i + 1);
        if (!Number.isFinite(pause) || pause > 30)
          throw Error(
            "Attio is rate limited. Retry after its requested window.",
          );
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(pause, 1) * 1000),
        );
        continue;
      }
      if (!response.ok)
        throw Error(
          "Attio " +
            kind +
            " " +
            path.split("?")[0] +
            " returned " +
            response.status,
        );
      return response.json();
    }
    throw Error("Attio read failed");
  }
  async function pages<T, U>(
    path: string,
    schema: z.ZodType<T>,
    project: (r: T) => U,
    id: (r: T) => string,
    limit = 200,
  ) {
    const out: U[] = [];
    const seen = new Set<string>();
    for (let offset = 0; offset <= 100000; ) {
      const result = path.endsWith("/query")
        ? await query(path, { limit, offset })
        : await query(path + "?limit=" + limit + "&offset=" + offset);
      const data = validate(
        z.object({ data: z.array(schema) }),
        result,
        "Attio " + path,
      ).data;
      if (offset + data.length > 100000) break;
      for (const item of data) {
        const k = id(item);
        if (seen.has(k))
          throw Error(
            "Overlapping pages in Attio " + path + ". Retry a clean read.",
          );
        seen.add(k);
        out.push(project(item));
      }
      if (!data.length) return out;
      offset += data.length;
    }
    throw Error("Attio read exceeded the configured bound");
  }
  return { pages, query };
}
export type Pages = ReturnType<typeof attioClient>["pages"];
