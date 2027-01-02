import { createServer } from "node:http";
import { handler } from "./http.mjs";
import { vercelStore, vault } from "./vault.mjs";
import { names } from "./run.mjs";
import { readFileSync } from "node:fs";
import { hash, revision } from "./contract.mjs";
import assert from "node:assert/strict";

export function verifyRelease(base = new URL("../", import.meta.url)) {
  const release = JSON.parse(readFileSync(new URL("release.json", base)));
  assert.equal(release.engine, revision);
  assert.equal(release.format, 1);
  for (const key of [
    "service/serve.mjs",
    "service/compute.mjs",
    "service/http.mjs",
    "report/measures.mjs",
    "map/lib/score.mjs",
    "engine/gtm/engine/lib/gtm/brief.ts",
  ])
    assert(Object.hasOwn(release.integrity, key));
  for (const [name, digest] of Object.entries(release.integrity))
    assert.equal(hash(readFileSync(new URL(name, base))), digest);
}
export function production(env = process.env) {
  verifyRelease();
  return configured(env);
}
export function configured(env) {
  const {
    DESK_ORIGIN: origin,
    DESK_LOGIN_HASH: loginHash,
    DESK_SESSION_KEY: sessionKey,
    BLOB_READ_WRITE_TOKEN: token,
    DESK_STORE_ID: storeId,
  } = env;
  assert(
    origin?.startsWith("https://") &&
      loginHash !== sessionKey &&
      !env.DESK_DATA_KEY,
  );
  const storage = vercelStore(token, storeId);
  return handler({
    config: { origin, loginHash, sessionKey, storeId },
    // A warm function must not retain the owner's key or an unlocked vault.
    openStore: (dataKey) => vault(storage, dataKey),
    env: Object.fromEntries(names.map((k) => [k, env[k]])),
  });
}
let functions;
export default async function desk(req, res) {
  try {
    functions ??= production();
    await functions(req, res);
  } catch {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    res.writeHead(503, {
      "Cache-Control": "no-store",
      "Content-Type": "text/plain",
      "X-Robots-Tag": "noindex",
    });
    res.end("Private service not configured.");
  }
}
if (import.meta.main) {
  let app;
  try {
    app = production();
  } catch {
    console.error("Private service configuration incomplete.");
    process.exit(1);
  }
  const port = Number(process.env.PORT || 3000);
  const server = createServer(app);
  server.headersTimeout = 15000;
  server.requestTimeout = 15000;
  server.listen(port, "0.0.0.0");
}
