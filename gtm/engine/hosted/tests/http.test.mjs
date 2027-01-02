import test from "node:test";
import assert from "node:assert/strict";
import { host } from "./host.mjs";
import { init, image, start } from "./fixture.mjs";
import { access, lifetime, ownerDataKey } from "../service/access.mjs";
import { secret } from "./store.mjs";
import { randomBytes } from "node:crypto";
import { hash } from "../service/contract.mjs";
import { configured, production } from "../service/serve.mjs";
async function http(t) {
  const { id, store } = await init();
  let now = start;
  const server = await host(store, { clock: () => now });
  t.after(server.close);
  const { origin, password } = server;
  const get = (path, cookie = "", headers = {}) =>
    fetch(origin + path, {
      headers: { cookie, ...headers },
      redirect: "manual",
    });
  const post = (path, values, cookie = "", from = origin) =>
    fetch(origin + path, {
      method: "POST",
      headers: { Origin: from, cookie },
      body: new URLSearchParams(values),
      redirect: "manual",
    });
  const signIn = async () => {
    const v = await post("/signin", { key: password });
    assert.equal(v.status, 303);
    const cookie = v.headers.get("set-cookie").split(";")[0];
    const html = await (await get("/", cookie)).text();
    const csrf = html.match(/name="csrf" value="([0-9a-f]+)"/)?.[1];
    assert(csrf);
    return { cookie, csrf, html };
  };
  return {
    get,
    post,
    signIn,
    password,
    server,
    base: "/desk/" + id + "/",
    expire() {
      now += lifetime * 1000;
    },
  };
}
test("an unpackaged checkout cannot start as a production server", () => {
  assert.throws(() => production({}));
});
test("configuration refuses cross-store and persistent data keys independently of packaging", () => {
  const settings = {
    DESK_ORIGIN: "https://desk.example.org",
    DESK_LOGIN_HASH: secret(),
    DESK_SESSION_KEY: secret(),
    DESK_STORE_ID: "store_DemoOnly",
    BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_DemoOnly_" + secret(),
  };
  assert.doesNotThrow(() => configured(settings));
  for (const changes of [
    { DESK_ORIGIN: "http://127.0.0.1" },
    { DESK_DATA_KEY: secret() },
    { DESK_STORE_ID: "store_Another" },
    { DESK_SESSION_KEY: settings.DESK_LOGIN_HASH },
    { BLOB_READ_WRITE_TOKEN: undefined },
  ]) {
    assert.throws(() => configured({ ...settings, ...changes }));
  }
});
test("anonymous response is generic. All direct links, data and writes require owner login", async (t) => {
  const { get, post, base, password } = await http(t);
  const root = await get("/");
  assert.match(await root.text(), /Owner access key/);
  assert.equal((await get("/health")).status, 204);
  for (const name of [
    "dashboard.html",
    "workbench.html",
    "graphed-map.html",
    "attention.csv",
    "demo.mp4",
    "seed.json",
    "api/index.js",
    "state",
    "agreements.json",
    "team.json",
  ]) {
    const r = await get(base + name);
    assert.equal(r.status, 401);
    assert(!(await r.text()).includes("synthetic"));
    assert.equal(r.headers.get("referrer-policy"), "no-referrer");
    assert.match(r.headers.get("cache-control"), /no-store/);
  }
  assert.equal((await post("/signin", { key: "wrong" })).status, 401);
  assert.equal(
    (await post("/signin", { key: password }, "", "https://elsewhere.invalid"))
      .status,
    403,
  );
  assert.equal(
    (await post("/signin", { key: password, hidden: "x" })).status,
    401,
  );
  assert.equal((await post("/refresh", { csrf: "no" })).status, 401);
});
test("signed sessions expire. Cross-origin requests and session edits fail closed", async (t) => {
  const { get, post, signIn, base, expire, server } = await http(t);
  const { cookie, csrf, html } = await signIn();
  assert.match(html, /Saved report/);
  assert.match(html, /\$500/);
  assert(!html.includes(server.password));
  assert(
    !html.includes("undefined") &&
      !html.includes("Music%20rights%20examples.pdf"),
  );
  assert(html.includes("0 current videos"));
  assert.equal(
    (await post("/refresh", { csrf }, cookie, "https://example.org")).status,
    403,
  );
  assert.equal((await post("/refresh", { csrf: "wrong" }, cookie)).status, 403);
  assert.equal((await post("/refresh", { csrf }, cookie)).status, 503);
  assert.equal((await get("/refresh", cookie)).status, 404);
  assert.equal((await get(base + "dashboard.html", cookie + "x")).status, 401);
  assert.equal(
    (await get(base + "dashboard.html", cookie + "; " + cookie)).status,
    401,
  );
  assert.match(
    (await post("/logout", { csrf }, cookie)).headers.get("set-cookie"),
    /Max-Age=0/,
  );
  expire();
  assert.equal((await get(base + "dashboard.html", cookie)).status, 401);
  const secure = access({
    ...server.config,
    origin: "https://desk.example.org",
  }).login(server.password);
  assert.match(secure, /^__Host-RecoupDesk=/);
  assert.match(secure, /Path=\/; HttpOnly; SameSite=Strict; Secure/);
});
test("protected reports serve only approved names, correct media ranges and private headers", async (t) => {
  const { get, signIn, base } = await http(t);
  const { cookie } = await signIn();
  const r = await get(base + "dashboard.html", cookie);
  assert.equal(r.status, 200);
  assert.match(
    r.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.match(await r.text(), /Private synthetic/);
  assert.equal(
    (await get(base + "attention.csv", cookie)).headers.get(
      "content-disposition",
    ),
    'attachment; filename="attention.csv"',
  );
  for (const path of [
    "team.json",
    "exclusions.json",
    "brief.json",
    "credentials",
    "seed.json",
    "%2e%2e%2fseed.json",
    "a%2Fb.png",
    "social/manifest.json",
    "dashboard.html?download=1",
    "node_modules/pg",
    "service/serve.mjs",
  ]) {
    assert([403, 404].includes((await get(base + path, cookie)).status));
  }
  assert.equal(
    (await get("/desk/" + "e".repeat(64) + "/workbench.html", cookie)).status,
    410,
  );
  const video = await get(base + "demo.mp4", cookie, { Range: "bytes=2-7" });
  assert.equal(video.status, 206);
  assert.equal(video.headers.get("content-range"), "bytes 2-7/" + image.length);
  assert.equal(await video.text(), image.subarray(2, 8).toString());
  assert.equal(
    (await get(base + "demo.mp4", cookie, { Range: "bytes=8-1" })).status,
    416,
  );
});

test("only the owner unlocks the approved store and protected sessions are bound to origin, expiry, key and store", () => {
  const login = randomBytes(32).toString("base64url");
  const config = {
    origin: "https://desk.example.org",
    loginHash: hash(login),
    sessionKey: secret(),
    storeId: "store_DemoStore",
  };
  const auth = access(config, () => start);
  const key = ownerDataKey(login, config.storeId);
  const issue = () => auth.login(login).split(";")[0];
  const cookie = issue(),
    other = issue();
  const read = (a, token = cookie) => a.auth({ headers: { cookie: token } });
  assert.equal(read(auth).dataKey, key);
  assert(!cookie.includes(key) && !cookie.includes(login));
  assert.notEqual(cookie, other);
  assert.notEqual(read(auth).csrf, read(auth, other).csrf);
  assert.notEqual(ownerDataKey(login, "store_Another"), key);
  assert.notEqual(
    ownerDataKey(randomBytes(32).toString("base64url"), config.storeId),
    key,
  );
  assert(!auth.login(config.loginHash));
  assert(!auth.login(config.sessionKey));
  assert(
    !read(
      auth,
      cookie.replace(/=(\d+)\./, (_, x) => "=" + (Number(x) - 1) + "."),
    ),
  );
  assert(!read(auth, cookie.slice(0, -1) + (cookie.endsWith("a") ? "b" : "a")));
  for (const change of [
    { origin: "https://other.example.org" },
    { storeId: "store_Other" },
    { sessionKey: secret() },
    { loginHash: secret() },
  ])
    assert(!read(access({ ...config, ...change }, () => start)));
  assert(!read(access(config, () => start + lifetime * 1000)));
});
