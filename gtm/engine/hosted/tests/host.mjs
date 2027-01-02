import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { handler } from "../service/http.mjs";
import { hash } from "../service/contract.mjs";
import { secret } from "./store.mjs";
export async function host(store, options = {}) {
  const password = randomBytes(32).toString("base64url"),
    sessionKey = secret();
  let serve;
  const server = createServer((req, res) => serve(req, res));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const config = {
    origin,
    loginHash: hash(password),
    sessionKey,
    storeId: "store_ExampleDesk123456",
  };
  serve = handler({ config, openStore: () => store, ...options });
  return {
    origin,
    password,
    config,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
