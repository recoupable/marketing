import {
  createHmac,
  randomBytes,
  timingSafeEqual,
  createCipheriv,
  createDecipheriv,
  hkdfSync,
} from "node:crypto";
import assert from "node:assert/strict";
import { digest, hash } from "./contract.mjs";
import { accessKey } from "./vault.mjs";
export const lifetime = 8 * 3600;
const equal = (a, b) =>
  Buffer.byteLength(a) === Buffer.byteLength(b) &&
  timingSafeEqual(Buffer.from(a), Buffer.from(b));
// The shared host has a sign-in verifier. It never receives a standing data key.
// The installer derives the same value from the owner's 32 random bytes and approved store.
export function ownerDataKey(login, storeId) {
  assert(
    /^[A-Za-z0-9_-]{43}$/.test(login) && /^store_[a-zA-Z0-9]+$/.test(storeId),
  );
  const raw = Buffer.from(login, "base64url");
  assert(raw.length === 32 && raw.toString("base64url") === login);
  return Buffer.from(
    hkdfSync(
      "sha256",
      raw,
      Buffer.from(storeId),
      "recoup/growth-desk/private-objects/v1",
      32,
    ),
  ).toString("hex");
}
export function access(
  { origin, loginHash, sessionKey, storeId },
  clock = Date.now,
) {
  const url = new URL(origin);
  assert(
    url.origin === origin &&
      (url.protocol === "https:" ||
        (url.protocol === "http:" && url.hostname === "127.0.0.1")),
  );
  assert(/^store_[a-zA-Z0-9]+$/.test(storeId));
  const key = accessKey(sessionKey);
  const wrapKey = Buffer.from(
    hkdfSync(
      "sha256",
      key,
      Buffer.from(storeId),
      "recoup/growth-desk/session/v1",
      32,
    ),
  );
  const binding = (expiration) =>
    Buffer.from(JSON.stringify([origin, storeId, loginHash, expiration]));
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
    if (!/^\d{10}\.[0-9a-f]{120}$/.test(value)) return;
    const [exp, payload] = value.split(".");
    const time = now();
    if (+exp <= time || +exp > time + lifetime) return;
    try {
      const sealed = Buffer.from(payload, "hex");
      const decipher = createDecipheriv(
        "aes-256-gcm",
        wrapKey,
        sealed.subarray(0, 12),
      );
      decipher.setAAD(binding(exp));
      decipher.setAuthTag(sealed.subarray(12, 28));
      const dataKey = Buffer.concat([
        decipher.update(sealed.subarray(28)),
        decipher.final(),
      ]);
      return { csrf: sign("form|" + value), dataKey: dataKey.toString("hex") };
    } catch {
      return;
    }
  }
  function login(value) {
    if (!/^[A-Za-z0-9_-]{43}$/.test(value) || !equal(hash(value), loginHash))
      return;
    // Only the browser holds this short-lived encrypted session. The expiration is authenticated.
    const expiration = String(now() + lifetime);
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", wrapKey, nonce);
    cipher.setAAD(binding(expiration));
    const encrypted = Buffer.concat([
      cipher.update(accessKey(ownerDataKey(value, storeId))),
      cipher.final(),
    ]);
    const sealed = Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
    return (
      label +
      "=" +
      expiration +
      "." +
      sealed.toString("hex") +
      suffix +
      "; Max-Age=" +
      lifetime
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
