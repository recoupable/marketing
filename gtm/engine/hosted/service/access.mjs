import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import assert from "node:assert/strict";
import { digest, hash } from "./contract.mjs";
import { accessKey } from "./vault.mjs";
export const lifetime = 8 * 3600;
const equal = (a, b) =>
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
export function access({ origin, loginHash, sessionKey }, clock = Date.now) {
  const url = new URL(origin);
  assert(
    url.origin === origin &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && url.hostname === "127.0.0.1")),
  );
  const key = accessKey(sessionKey);
  assert(digest.test(loginHash) && sessionKey !== loginHash);
  const label = url.protocol === "https:" ? "__Host-RecoupDesk" : "DeskTesting";
  const suffix =
    "; Path=/; HttpOnly; SameSite=Strict" +
    (url.protocol === "https:" ? "; Secure" : "");
  const sign = (msg) =>
    createHmac("sha256", key)
      .update(origin + "|" + loginHash + "|" + msg)
      .digest("hex");
  const now = () => Math.floor(clock() / 1000);
  function auth(req) {
    const cookie = (req.headers.cookie ?? "")
      .split(";")
      .map((s) => s.trim())
      .filter((x) => x.startsWith(label + "="));
    if (cookie.length !== 1) return;
    const value = cookie[0].slice(label.length + 1);
    if (!/^\d{10}\.[0-9a-f]{32}\.[0-9a-f]{64}$/.test(value)) return;
    const [exp, nonce, mac] = value.split(".");
    if (
      +exp <= now() ||
      +exp > now() + lifetime ||
      !equal(sign(exp + "." + nonce), mac)
    )
      return;
    return sign("form|" + value);
  }
  function login(value) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(value) || !equal(hash(value), loginHash))
      return;
    const data =
      String(now() + lifetime) + "." + randomBytes(16).toString("hex");
    return (
      label + "=" + data + "." + sign(data) + suffix + "; Max-Age=" + lifetime
    );
  }
  function valid(req) {
    const { host, origin: from, "sec-fetch-site": site } = req.headers;
    if (host !== url.host) return false;
    if (req.method === "POST")
      return from === origin && (!site || site === "same-origin");
    return req.method === "GET" || req.method === "HEAD";
  }
  return { auth, login, valid, logout: label + "=" + suffix + "; Max-Age=0" };
}
export async function form(req) {
  assert(
    /^application\/x-www-form-urlencoded(;\s*charset=utf-8)?$/i.test(
      req.headers["content-type"] ?? "",
    ),
  );
  assert(!req.headers["content-encoding"]);
  let total = 0;
  const chunks = [];
  for await (const chunk of req) {
    total += chunk.length;
    assert(total <= 512);
    chunks.push(Buffer.from(chunk));
  }
  const params = new URLSearchParams(Buffer.concat(chunks).toString("utf8"));
  assert(params.size === 1);
  return params;
}
