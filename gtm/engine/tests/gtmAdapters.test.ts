import assert from "node:assert/strict";
import test from "node:test";
import { readAttio } from "../lib/gtm/attio.ts";
import { readGraphed } from "../lib/gtm/graphed.ts";
import { watchlist } from "../lib/gtm/watchlist.ts";
import { fixture, response, today } from "./gtmFixture.ts";
import { brief } from "../lib/gtm/brief.ts";

test("unexpected workspace, missing lists and non-query Attio requests stop early", async () => {
  let calls = 0;
  await assert.rejects(
    readAttio("expected", "fake", "team", async () => {
      calls++;
      return response({ workspace_slug: "other", workspace_id: "bad" });
    }),
    /Unexpected/,
  );
  assert.equal(calls, 1);
  await assert.rejects(
    readAttio("expected", "fake", "team", async (url) =>
      String(url).endsWith("self")
        ? response({ workspace_slug: "expected", workspace_id: "id" })
        : response({ data: [] }),
    ),
    /Missing/,
  );
  await assert.rejects(
    readAttio(
      "expected",
      "fake",
      "team",
      async () =>
        new Response(null, { status: 429, headers: { "retry-after": "3600" } }),
    ),
    /rate limited/,
  );
});
test("the sales adapter excludes personal lists including on short pages, catches overlap and keeps task links", async () => {
  let repeat = false;
  const fetcher: typeof fetch = async (url, init) => {
    const path = new URL(String(url)).pathname;
    const offset = init?.body ? JSON.parse(String(init.body)).offset : 0;
    if (init?.body) assert.ok(path.endsWith("/query"));
    if (path.endsWith("/self"))
      return response({ workspace_slug: "sales", workspace_id: "id" });
    if (path.endsWith("/lists"))
      return response({
        data: [
          "target_accounts",
          "warm_leads",
          "customers",
          "active_accounts",
          "personal_brand_newsletter",
        ].map((api_slug) => ({ api_slug })),
      });
    if (path.includes("personal_brand_newsletter") && !offset)
      return response({
        data: [
          {
            id: { entry_id: "entry" },
            parent_record_id: "p0",
            parent_object: "people",
            created_at: today,
            entry_values: {},
          },
        ],
      });
    if (path.includes("objects/people") && offset < 2)
      return response({
        data: [
          {
            id: { record_id: "p" + (repeat ? 0 : offset) },
            created_at: today,
            values: {
              email_addresses: [
                { email_address: "team" + offset + "@company.example" },
              ],
            },
          },
        ],
      });
    if (
      path.endsWith("/tasks") &&
      new URL(String(url)).searchParams.get("offset") === "0"
    )
      return response({
        data: [
          {
            id: { task_id: "t0" },
            is_completed: false,
            deadline_at: null,
            linked_records: [{ target_record_id: "d0" }],
          },
        ],
      });
    return response({ data: [] });
  };
  const sales = await readAttio("sales", "fixture", "sales", fetcher);
  assert.equal(sales.totals.people, 2);
  assert.equal(sales.people.length, 1);
  assert.deepEqual(sales.personalExclusions, ["team0@company.example"]);
  assert.equal(sales.lists.personal_brand_newsletter, undefined);
  assert.deepEqual(sales.tasks[0].linked, ["d0"]);
  repeat = true;
  await assert.rejects(
    readAttio("sales", "fixture", "sales", fetcher),
    /Overlapping/,
  );
});
test("TAM team reads use bounded pages, preserved holds and research evidence pending verification", async () => {
  const data = [
    { id: 11, domain: "www.a.example", name: "A", status: "NEW" },
    { id: 12, domain: "b.example", status: "CONTACTED", name: "B" },
  ];
  const origin = "https://example.graphed.cloud";
  let calls = 0;
  const fetcher: typeof fetch = async (x, init) => {
    calls++;
    const u = new URL(String(x));
    assert.equal(u.origin, origin);
    assert.equal(init?.redirect, "error");
    assert.equal(init?.method, undefined);
    assert.equal(u.searchParams.has("token"), false);
    assert.ok(u.pathname.startsWith("/v1/workspaces/demo/accounts"));
    if (u.pathname.endsWith("accounts"))
      return response({
        total: 2,
        rows: [data[Number(u.searchParams.get("offset"))]],
      });
    const a = data.find((r) => r.id === Number(u.pathname.split("/").at(-1)))!;
    return response({
      ...a,
      contacts: [
        {
          name: "Casey",
          email_status: "ok",
          title: "CEO",
          email: "casey@other.example",
        },
      ],
      signals: [
        {
          occurred_at: today,
          type: "headcount",
          point: "Team expansion",
          url: "https://a.example/jobs",
        },
        {
          type: "funding",
          point: "Unsupported",
          occurred_at: today,
          url: null,
        },
      ],
    });
  };
  const result = await readGraphed(origin, "demo", "tam_fake", today, fetcher);
  assert.equal(calls, 4);
  assert.equal(result.accounts[1].status, "hold");
  assert.equal(result.accounts[0].domain, "a.example");
  assert.equal(result.unusable, 2);
  assert.ok(result.signals.every((s) => !s.verified));
  assert.ok(result.contacts.every((c) => !c.roleVerified && !c.verifiedOn));
  await assert.rejects(
    readGraphed("https://attacker.invalid", "demo", "tam_fake", today, fetcher),
    /origin/,
  );
  await assert.rejects(
    readGraphed(origin, "demo", "tam_fake", today, async (url) =>
      String(url).includes("?")
        ? response({ total: 1, rows: [data[0]] })
        : response({ ...data[1], signals: [], contacts: [] }),
    ),
    /identity/,
  );
});
test("board identity and dates determine evidence, not update timestamps", async () => {
  const input = [
    {
      domain: "acme.example",
      board: "acme",
      verifiedOn: today,
      employer: "ACME",
      terms: ["royalt"],
    },
  ];
  const sample = {
    title: "Royalties Analyst",
    first_published: "2026-10-01T03:00:00Z",
    updated_at: "2026-11-20T03:00:00Z",
    absolute_url: "https://job-boards.greenhouse.io/acme/jobs/99",
    id: 99,
  };
  const fake: typeof fetch = async () =>
    response({
      jobs: [
        sample,
        sample,
        { ...sample, id: 55, first_published: null },
        { ...sample, id: 66, title: "Royalties internship" },
        { ...sample, id: 101, absolute_url: "https://other.example/role" },
      ],
    });
  const pass = await watchlist(input, today, [], fake);
  assert.equal(pass.added, 2);
  assert.equal(pass.signals[0].verified, true);
  assert.equal(pass.signals[0].at, "2026-10-01");
  assert.equal(pass.signals[1].verified, false);
  const repeated = await watchlist(input, today, pass.signals, fake);
  assert.equal(repeated.added, 0);
  assert.equal(
    (
      await watchlist(input, today, pass.signals, async () =>
        response({ jobs: [] }),
      )
    ).removed,
    2,
  );
  await assert.rejects(
    watchlist([...input, ...input], today, [], fake),
    /only one account/,
  );
  await assert.rejects(
    watchlist(input, today, [], async () => response({}, 500)),
    /retained/,
  );
});
test("unknown or changed media cannot inherit a creative review", async (t) => {
  const { src, dir, b } = await fixture(t);
  dir.save("transfer.mp4", "not real media");
  dir.save("media.json", [
    {
      id: "transfer",
      version: b.assets[0].version,
      sha256: "a".repeat(64),
      poster: "a".repeat(64),
      renderer: "a".repeat(64),
    },
  ]);
  await assert.rejects(brief(dir, src), /Media changed/);
});
