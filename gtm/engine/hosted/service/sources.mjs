import assert from "node:assert/strict";
const crm = ["GTM_TEAM_TOKEN", "GTM_SALES_TOKEN"];
const bearer = (env, key) => "Bearer " + env[key];
const attributes = [
  "list_configuration",
  "list_entry",
  "object_configuration",
  "record_permission",
  "task",
  "user_management",
];
const allowed = (v, expect) => assert(expect.includes(v));
function attest(kind, user, seed) {
  const { ids, workspaces } = seed;
  const workspace = workspaces[kind];
  assert(user.workspace_slug === workspace && user.workspace_id === ids[kind]);
  const raw = user.scope ?? user.scopes;
  const permissions = typeof raw === "string" ? raw.trim().split(/\s+/) : raw;
  assert(
    Array.isArray(permissions) &&
      permissions.every(
        (s) => typeof s === "string" && /^[a-z_]+:read$/.test(s),
      ),
  );
  for (const field of [...attributes, ...(kind === "team" ? ["note"] : [])])
    assert(permissions.includes(field + ":read"));
}
export async function inspectCrm(seed, env, request = fetch) {
  const { ids } = seed;
  assert(ids.team !== ids.sales && env.GTM_TEAM_TOKEN !== env.GTM_SALES_TOKEN);
  for (const [i, kind] of ["team", "sales"].entries()) {
    const response = await request("https://api.attio.com/v2/self", {
      method: "GET",
      redirect: "error",
      headers: { Authorization: bearer(env, crm[i]) },
      signal: AbortSignal.timeout(15000),
    });
    assert(response.ok);
    attest(kind, await response.json(), seed);
  }
}
export function restrictedFetch(seed, env, request = fetch) {
  const { scope } = seed;
  const charges = new Set(
    JSON.parse(seed.files["charges.json"]).map((x) => x.charge),
  );
  const publicHosts = new Set(
    JSON.parse(seed.files["press-config.json"]).hosts,
  );
  const boardUrls = JSON.parse(seed.files["watchlist.json"]).map(
    (x) => "/v1/boards/" + x.board + "/jobs",
  );
  return async function (input, init = {}) {
    const url = new URL(input);
    const {
      protocol,
      hostname,
      username,
      password,
      port,
      pathname,
      searchParams: params,
    } = url;
    const method = init.method ?? "GET",
      headers = new Headers(init.headers),
      auth = headers.get("authorization");
    assert(
      protocol === "https:" &&
        !username &&
        !password &&
        !port &&
        !url.hash &&
        init.redirect === "error",
    );
    assert(!headers.has("cookie") && !headers.has("proxy-authorization"));
    assert(method === "GET" || method === "POST");
    if (method === "GET") assert(!init.body);
    if (hostname === "api.attio.com") {
      allowed(
        auth,
        crm.map((k) => bearer(env, k)),
      );
      if (method === "GET") {
        allowed(pathname, [
          "/v2/self",
          "/v2/lists",
          "/v2/workspace_members",
          "/v2/tasks",
          "/v2/notes",
        ]);
        if (pathname === "/v2/notes") assert(auth === bearer(env, crm[0]));
        for (const [key, value] of params)
          assert(["limit", "offset"].includes(key) && /^\d+$/.test(value));
      } else {
        assert(
          /^\/v2\/(?:objects\/(?:companies|people|deals)\/records|lists\/[a-z0-9_]+\/entries)\/query$/.test(
            pathname,
          ),
        );
        const body = JSON.parse(init.body);
        assert.deepEqual(Object.keys(body).sort(), ["limit", "offset"]);
        assert(
          Number.isInteger(body.limit) &&
            body.limit > 0 &&
            body.limit <= 200 &&
            Number.isInteger(body.offset) &&
            body.offset >= 0,
        );
        assert(!url.search);
      }
    } else if (hostname === "api.stripe.com") {
      assert(method === "GET" && auth === bearer(env, "GTM_STRIPE_READ_TOKEN"));
      if (pathname === "/v1/refunds") {
        assert(
          charges.has(params.get("charge")) && params.get("limit") === "100",
        );
        for (const k of params.keys())
          allowed(k, ["charge", "limit", "starting_after"]);
      } else
        assert(
          pathname.startsWith("/v1/charges/") &&
            charges.has(pathname.slice("/v1/charges/".length)) &&
            !url.search,
        );
    } else if (hostname === "api.vercel.com") {
      assert(
        auth === bearer(env, "GTM_VERCEL_READ_TOKEN") &&
          params.get("teamId") === scope.team,
      );
      if (method === "GET") {
        assert(
          pathname === "/v1/query/web-analytics/events/aggregate" &&
            params.get("projectId") === scope.project,
        );
      } else {
        assert(pathname === "/v2/observability/query");
        const data = JSON.parse(init.body);
        assert(
          data.metric === "vercel.request.count" &&
            data.aggregation === "sum" &&
            data.limit === 50,
        );
        assert.deepEqual(data.scope, {
          type: "project",
          ownerId: scope.team,
          projectIds: [scope.project],
        });
        assert.deepEqual(data.groupBy, ["http_status"]);
      }
    } else {
      assert(!auth && method === "GET" && [...headers.keys()].length === 0);
      if (hostname === "boards-api.greenhouse.io") allowed(pathname, boardUrls);
      else
        assert(
          publicHosts.has(hostname) && pathname === "/wp-json/wp/v2/posts",
        );
    }
    return request(url, init);
  };
}
