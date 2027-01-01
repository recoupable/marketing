import { website } from "#gtm/website.ts";
import { pathFilter, responseCounts } from "./intake-evidence.mjs";
import assert from "node:assert/strict";

export async function marketing(asOf, token, scope, fetcher = fetch) {
  assert(token);
  const { team, project } = scope;
  async function request(path, body) {
    const url = new URL(path, "https://api.vercel.com");
    assert(
      url.origin === "https://api.vercel.com" &&
        url.searchParams.get("teamId") === team,
    );
    assert(
      body
        ? url.pathname === "/v2/observability/query"
        : url.pathname === "/v1/query/web-analytics/events/aggregate" &&
            url.searchParams.get("projectId") === project,
    );
    const r = await fetcher(url, {
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(30000),
    });
    assert(r.ok);
    return r.json();
  }
  const web = await website(project, team, asOf, (path) => request(path));
  const { since, until } = web.query;
  const win = { project, team, since, until, readAt: new Date().toISOString() };
  const query = {
    metric: "vercel.request.count",
    aggregation: "sum",
    groupBy: ["http_status"],
    filter: "(" + pathFilter + ") and (environment eq 'production')",
    startTime: since,
    endTime: until,
    granularity: { days: 1 },
  };
  let responses;
  try {
    const result = await request("/v2/observability/query?teamId=" + team, {
      ...query,
      scope: { type: "project", ownerId: team, projectIds: [project] },
      limit: 50,
    });
    const select = (r) => ({
      http_status: r.http_status,
      vercel_request_count_sum: r.vercel_request_count_sum,
    });
    const report = {
      query,
      summary: result.summary.map(select),
      data: result.data.map((r) => ({ ...select(r), timestamp: r.timestamp })),
    };
    responseCounts(report, win);
    responses = { ...win, available: true, report };
  } catch {
    responses = { ...win, available: false };
  }
  return { web, responses };
}
