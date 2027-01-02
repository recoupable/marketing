import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { inspectCrm, restrictedFetch } from "../service/sources.mjs";
import { pathFilter, statuses } from "../service/intake-evidence.mjs";
import { marketing } from "../service/website.mjs";
import { vercelStore, vault } from "../service/vault.mjs";
import { sample, env } from "./fixture.mjs";
import { secret } from "./store.mjs";

const baseSeed = sample().seed;
const { scope, ids } = baseSeed;
const permissions =
  "list_configuration:read list_entry:read object_configuration:read record_permission:read task:read user_management:read";
const opts = (key) => ({
  redirect: "error",
  headers: { authorization: "Bearer " + env[key] },
});
const crmProxy =
  (override = {}, which = "team") =>
  async (url, { headers }) => {
    const kind =
      headers.Authorization === "Bearer " + env.GTM_TEAM_TOKEN
        ? "team"
        : "sales";
    const body = {
      workspace_slug: baseSeed.workspaces[kind],
      workspace_id: ids[kind],
      scope: permissions + (kind === "team" ? " note:read" : ""),
    };
    return Response.json(kind === which ? { ...body, ...override } : body);
  };
test("both CRM credentials must identify their pinned workspaces and expose read-only permissions", async () => {
  await inspectCrm(baseSeed, env, crmProxy());
  for (const override of [
    { workspace_id: ids.team },
    { workspace_slug: "other" },
    { scope: permissions.replace("task:read", "") },
    { scope: permissions + " record_permission:write" },
    { scope: null },
  ]) {
    await assert.rejects(
      inspectCrm(baseSeed, env, crmProxy(override, "sales")),
    );
  }
  for (const override of [
    { workspace_id: ids.sales },
    { workspace_slug: "other" },
    { scope: permissions },
    { scope: permissions + " note:read record_permission:read-write" },
    { scope: null },
  ]) {
    await assert.rejects(inspectCrm(baseSeed, env, crmProxy(override)));
  }
});
test("outside domains, broad financial queries, redirects and mutations never reach a service", async () => {
  const seed = sample().seed;
  seed.files["charges.json"] = '[{"charge":"ch_fixture"}]';
  seed.files["watchlist.json"] = '[{"board":"example"}]';
  seed.files["press-config.json"] = '{"hosts":["www.wmg.com"]}';
  const outgoing = [];
  const request = restrictedFetch(seed, env, async (url, options) => {
    outgoing.push([url.hostname, options.method ?? "GET"]);
    return Response.json({});
  });
  const crm = opts("GTM_TEAM_TOKEN"),
    finance = opts("GTM_STRIPE_READ_TOKEN");
  const list = { ...crm, method: "POST", body: '{"limit":200,"offset":0}' };
  for (const [url, options] of [
    ["https://api.attio.com/v2/self", crm],
    ["https://api.attio.com/v2/tasks?limit=100&offset=200", crm],
    ["https://api.attio.com/v2/lists/agency_leads/entries/query", list],
    ["https://api.attio.com/v2/objects/people/records/query", list],
    ["https://api.stripe.com/v1/charges/ch_fixture", finance],
    ["https://api.stripe.com/v1/refunds?charge=ch_fixture&limit=100", finance],
    ["https://www.wmg.com/wp-json/wp/v2/posts", { redirect: "error" }],
    [
      "https://boards-api.greenhouse.io/v1/boards/example/jobs",
      { redirect: "error" },
    ],
  ])
    await request(url, options);
  for (const [url, options] of [
    ["https://api.attio.com/v2/tasks", { ...crm, method: "POST" }],
    [
      "https://api.attio.com/v2/objects/people/records/query",
      { ...list, body: '{"delete":true}' },
    ],
    ["https://api.attio.com/v2/objects/people/records", list],
    ["https://api.attio.com/v2/self", finance],
    ["https://api.attio.com/v2/self", { ...crm, redirect: "follow" }],
    ["https://api.attio.com.evil.invalid/v2/self", crm],
    ["http://api.attio.com/v2/self", crm],
    ["https://api.stripe.com/v1/charges", finance],
    ["https://api.stripe.com/v1/charges/ch_other", finance],
    ["https://api.stripe.com/v1/refunds?charge=ch_other&limit=100", finance],
    ["https://www.wmg.com/wp-json/wp/v2/posts", crm],
    ["https://api.post-bridge.com/v1/posts", crm],
    [
      "https://boards-api.greenhouse.io/v1/boards/other/jobs",
      { redirect: "error" },
    ],
  ])
    await assert.rejects(request(url, options));
  assert.equal(outgoing.length, 8);
});
test("direct Vercel read queries only the configured project and distinguishes missing response coverage from zero", async () => {
  const seed = sample().seed;
  seed.files["press-config.json"] = '{"hosts":[]}';
  const methods = [];
  const request = restrictedFetch(seed, env, async (url, options) => {
    methods.push(options.method);
    assert.equal(url.searchParams.get("teamId"), scope.team);
    if (options.method === "GET") {
      assert.equal(url.searchParams.get("projectId"), scope.project);
      return Response.json({ data: [] });
    }
    const query = JSON.parse(options.body);
    assert.equal(query.limit, 50);
    assert.equal(query.startTime, "2026-12-02T00:00:00.000Z");
    assert.equal(query.endTime, "2027-01-01T00:00:00.000Z");
    return Response.json({ data: [], summary: [] });
  });
  const r = await marketing(
    "2027-01-01",
    env.GTM_VERCEL_READ_TOKEN,
    scope,
    request,
  );
  assert.equal(r.responses.available, false);
  assert(!r.responses.report);
  assert.deepEqual(methods, ["GET", "GET", "GET", "GET", "GET", "GET", "POST"]);
  await assert.rejects(
    marketing("2027-01-01", env.GTM_VERCEL_READ_TOKEN, scope, async () =>
      Response.json({ data: [] }, { status: 403 }),
    ),
  );
});
test("real Blob SDK requests only private storage, bypasses CDN and supplies the previous ETag on concurrent changes", async (t) => {
  const token =
    "vercel_blob_rw_ExampleDesk123456_" + randomBytes(24).toString("hex");
  assert.throws(() => vercelStore(token, "store_OtherStore"));
  assert.throws(() => vercelStore(token));
  const db = vault(vercelStore(token, "store_ExampleDesk123456"), secret());
  const requests = [],
    stored = new Map();
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input),
      headers = new Headers(init.headers);
    const get = init.method === "GET",
      key = get ? url.pathname.slice(1) : url.searchParams.get("pathname");
    const record = stored.get(key);
    requests.push([init.method, headers.get("x-if-match")]);
    if (headers.get("authorization") !== "Bearer " + token)
      throw Error("Authorization");
    if (get) {
      assert.equal(
        url.hostname,
        "exampledesk123456.private.blob.vercel-storage.com",
      );
      assert.equal(url.searchParams.get("cache"), "0");
      if (!record) return new Response(null, { status: 404 });
      return new Response(record.body, {
        headers: {
          etag: record.tag,
          "content-length": String(record.body.length),
        },
      });
    }
    assert.equal(init.method, "PUT");
    assert.equal(headers.get("x-vercel-blob-access"), "private");
    assert.equal(headers.get("x-add-random-suffix"), "0");
    assert.equal(headers.get("x-allow-overwrite"), record ? "1" : "0");
    assert.equal(headers.get("x-if-match"), record?.tag ?? null);
    const tag = "tag-" + requests.length;
    stored.set(key, { tag, body: Buffer.from(init.body) });
    return Response.json({
      pathname: key,
      etag: tag,
      url: "https://exampledesk123456.private.blob.vercel-storage.com/" + key,
      downloadUrl: "https://example.invalid/a?download=1",
      contentType: "application/octet-stream",
    });
  });
  assert.equal(await db.state(), null);
  const first = {
    format: 1,
    current: "d".repeat(64),
    inputs: "e".repeat(64),
    message: "do not expose",
  };
  const tag = await db.save(first, null);
  assert.deepEqual(await db.state(), { tag, body: first });
  const next = { ...first, attempt: 1 };
  await db.save(next, tag);
  assert.deepEqual((await db.state()).body, next);
  assert(![...stored.values()][0].body.includes("do not expose"));
  assert.equal(requests.length, 5);
});

test("request metrics normalize numeric and text codes without counting a status twice", () => {
  const win = {
    ...scope,
    since: "2027-01-01T00:00:00.000Z",
    until: "2027-01-02T00:00:00.000Z",
  };
  const query = {
    metric: "vercel.request.count",
    aggregation: "sum",
    groupBy: ["http_status"],
    granularity: { days: 1 },
    filter: "(" + pathFilter + ") and (environment eq 'production')",
    startTime: win.since,
    endTime: win.until,
  };
  const summary = [
    { http_status: 200, vercel_request_count_sum: 3 },
    { http_status: "503", vercel_request_count_sum: 1 },
  ];
  const data = summary.map((row, i) => ({
    ...row,
    http_status: i ? 503 : "200",
    timestamp: win.since,
  }));
  const snapshot = {
    ...win,
    available: true,
    report: { summary, data, query },
  };
  assert.deepEqual(statuses(snapshot, win), [
    { response: "200 · Successful request", count: 3 },
    { response: "5xx · Server errors", count: 1 },
  ]);
  summary.push({ ...summary[0], http_status: "200" });
  assert.equal(statuses(snapshot, win), undefined);
});
