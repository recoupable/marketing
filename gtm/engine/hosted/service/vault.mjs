import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { gzipSync, gunzipSync } from "node:zlib";
import { get, put, del, BlobPreconditionFailedError } from "@vercel/blob";
import { hash, json, digest } from "./contract.mjs";
import assert from "node:assert/strict";
export class Conflict extends Error {
  constructor() {
    super("Busy");
  }
}
const maxBytes = 24 * 1024 ** 2;
const objectName = /^(?:state|(?:report|asset|inputs)-[0-9a-f]{64})$/;
export function accessKey(value) {
  assert(/^[a-f0-9]{64}$/.test(value));
  return Buffer.from(value, "hex");
}
export function vercelStore(token, storeId) {
  // Require a separately reviewed store ID. Never fall back to an ambient account or store.
  assert(/^store_[a-zA-Z0-9]+$/.test(storeId));
  assert(
    typeof token === "string" &&
      token.startsWith("vercel_blob_rw_" + storeId.slice(6) + "_") &&
      token.split("_")[4]?.length > 0,
  );
  const privateHost =
    storeId.slice(6).toLowerCase() + ".private.blob.vercel-storage.com";
  function path(k) {
    assert(objectName.test(k));
    return "desk/v1/" + k + ".sealed";
  }
  return {
    async read(k) {
      const res = await get(path(k), {
        access: "private",
        useCache: false,
        token,
        abortSignal: AbortSignal.timeout(30000),
      });
      if (!res) return null;
      assert(
        res.statusCode === 200 &&
          res.blob.etag &&
          res.blob.pathname === path(k) &&
          res.blob.size < maxBytes,
      );
      const parts = [];
      let length = 0;
      for await (const chunk of res.stream) {
        length += chunk.length;
        assert(length < maxBytes);
        parts.push(Buffer.from(chunk));
      }
      const buffer = Buffer.concat(parts);
      if (res.blob.size) assert(buffer.length === res.blob.size);
      return { tag: res.blob.etag, buffer };
    },
    async write(k, buffer, tag) {
      assert(buffer.length < maxBytes && (tag === null || !!tag));
      try {
        const item = await put(path(k), buffer, {
          access: "private",
          token,
          addRandomSuffix: false,
          allowOverwrite: !!tag,
          ...(tag ? { ifMatch: tag } : {}),
          contentType: "application/octet-stream",
          abortSignal: AbortSignal.timeout(45000),
        });
        const url = new URL(item.url);
        assert(
          url.protocol === "https:" &&
            url.host === privateHost &&
            item.pathname === path(k) &&
            item.etag,
        );
        return item.etag;
      } catch (e) {
        // Never use unconditional overwrite to recover from a race.
        if (e instanceof BlobPreconditionFailedError) throw new Conflict();
        throw e;
      }
    },
    async drop(k, tag) {
      assert(/^report-/.test(k) && tag);
      await del(path(k), {
        token,
        ifMatch: tag,
        abortSignal: AbortSignal.timeout(15000),
      });
    },
  };
}
export function vault(storage, hex) {
  const key = accessKey(hex);
  function aad(k) {
    assert(objectName.test(k));
    return Buffer.from("desk:v1:" + k);
  }
  function protect(k, bytes) {
    assert(bytes.length < maxBytes);
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, nonce);
    cipher.setAAD(aad(k));
    const packed = Buffer.concat([
      cipher.update(gzipSync(bytes, { level: 3 })),
      cipher.final(),
    ]);
    return Buffer.concat([nonce, cipher.getAuthTag(), packed]);
  }
  function unwrap(k, buffer) {
    assert(buffer.length >= 28 && buffer.length < maxBytes);
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      buffer.subarray(0, 12),
    );
    decipher.setAAD(aad(k));
    decipher.setAuthTag(buffer.subarray(12, 28));
    const gz = Buffer.concat([
      decipher.update(buffer.subarray(28)),
      decipher.final(),
    ]);
    return gunzipSync(gz, { maxOutputLength: maxBytes });
  }
  async function read(k) {
    const r = await storage.read(k);
    if (!r) return null;
    return { tag: r.tag, bytes: unwrap(k, r.buffer) };
  }
  async function find(type, id) {
    assert(["asset", "report", "inputs"].includes(type) && digest.test(id));
    const r = await read(type + "-" + id);
    assert(r && hash(r.bytes) === id);
    return type === "asset" ? r.bytes : JSON.parse(r.bytes);
  }
  async function ensure(type, value) {
    assert(["asset", "report", "inputs"].includes(type));
    const data = type === "asset" ? value : json(value);
    const id = hash(data),
      name = type + "-" + id;
    const present = await read(name);
    if (present) assert(present.bytes.equals(data));
    else {
      await storage.write(name, protect(name, data), null);
      const confirmed = await read(name);
      assert(confirmed && confirmed.bytes.equals(data));
    }
    return id;
  }
  return {
    ensure,
    find,
    async state() {
      const r = await read("state");
      return r ? { body: JSON.parse(r.bytes), tag: r.tag } : null;
    },
    async save(body, tag) {
      assert(
        body.format === 1 &&
          digest.test(body.inputs) &&
          digest.test(body.current),
      );
      const bytes = json(body);
      return storage.write("state", protect("state", bytes), tag);
    },
    async retire(id) {
      assert(digest.test(id));
      const name = "report-" + id;
      const r = await read(name);
      if (r) await storage.drop(name, r.tag);
    },
  };
}
