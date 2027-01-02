import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { z } from "zod";
import { validate } from "./normalize.ts";
const response = z.object({ data: z.array(z.unknown()).max(99) });
export const names = ["inquiry_failed", "inquiry_started", "inquiry_submitted"];
export const filter = (events: string[]) =>
  events.map((v) => "eventName eq '" + v + "'").join(" or ");
export type Client = (query: string) => Promise<unknown>;

// Use the documented GET endpoint and the operator's existing Vercel CLI login. Do not pass
// database credentials, other provider tokens or session cookies to the subprocess.
const cli: Client = async (path) => {
  try {
    const { stdout } = await promisify(execFile)(
      "vercel",
      ["api", path, "--method", "GET"],
      {
        env: {
          HOME: process.env.HOME,
          PATH: process.env.PATH,
          TMPDIR: process.env.TMPDIR,
          VERCEL_TELEMETRY_DISABLED: "1",
        },
        timeout: 30000,
        maxBuffer: 1024 * 1024,
      },
    );
    return JSON.parse(stdout);
  } catch {
    throw Error(
      "Vercel Web Analytics read failed. Check CLI access to the selected project. Previous snapshot retained.",
    );
  }
};

export function analyticsReader(
  project: string,
  team: string,
  asOf: string,
  query: Client = cli,
) {
  if (!/^prj_[a-zA-Z0-9]+$/.test(project) || !/^team_[a-zA-Z0-9]+$/.test(team))
    throw Error("Expected Vercel project and team IDs");
  const last = Date.parse(asOf),
    since = new Date(last - 30 * 86400000).toISOString();
  const until = new Date(last).toISOString();
  const read = async (by: string[], condition?: string) => {
    const p = new URLSearchParams({
      projectId: project,
      teamId: team,
      since,
      until: new Date(last - 1).toISOString(),
      limit: "100",
    });
    for (const k of by) p.append("by", k);
    if (condition) p.set("filter", condition);
    const result = await query(
      "/v1/query/web-analytics/events/aggregate?" + p.toString(),
    );
    return validate(
      response,
      result,
      "Analytics response or possible 100-row truncation",
    ).data.map((row) => normalizeGroup(row, by));
  };

  return { read, since, until };
}

// Vercel can return the exact grouping key, a named eventData map or a
// single eventData value. Never guess a dimension for an ambiguous scalar.
function normalizeGroup(row: unknown, by: string[]) {
  if (!row || typeof row !== "object" || !("eventData" in row)) return row;
  const out: Record<string, unknown> = { ...row };
  const keys = by.filter((k) => k.startsWith("eventData/"));
  const data = row.eventData;
  for (const k of keys) {
    const name = k.slice("eventData/".length);
    const value =
      data && typeof data === "object"
        ? (data as Record<string, unknown>)[name]
        : keys.length === 1
          ? data
          : undefined;
    if (value != null && out[k] != null && out[k] !== value)
      throw Error("Conflicting analytics dimensions");
    if (value != null) out[k] = value;
  }
  return out;
}
