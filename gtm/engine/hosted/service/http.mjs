import { createHash } from "node:crypto";
import { access, form } from "./access.mjs";
import { home, login } from "./pages.mjs";
import { latest, refresh } from "./desk.mjs";
import { hash, assetFile, reportFile, verifyReport } from "./contract.mjs";
import { Conflict } from "./vault.mjs";
import { ready } from "./run.mjs";

function headers(res) {
  for (const [name, value] of Object.entries({
    "Cache-Control": "private, no-store, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=()",
    "Content-Security-Policy":
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  }))
    res.setHeader(name, value);
}
function social(body) {
  // Only the approved, portable campaign library is hosted. Keep private planning notes off the server.
  return body
    .replace(
      /href="\.\.\/example-([a-z-]+)\.pdf"/g,
      'href="../example-$1.html"',
    )
    .replace(
      /<footer>[\s\S]*?<\/footer>/,
      '<footer><a href="../workbench.html#Studio">Studio ↗</a><a href="../workbench.html#Sources">Sources ↗</a></footer>',
    );
}
function send(req, res, status = 200, payload = "", kind = "txt") {
  const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(payload);
  const types = {
    txt: "text/plain; charset=utf-8",
    html: "text/html; charset=utf-8",
    csv: "text/csv; charset=utf-8",
    mp4: "video/mp4",
    png: "image/png",
    pdf: "application/pdf",
  };
  res.setHeader("Content-Type", types[kind]);
  if (kind === "html") {
    // A no-referrer policy on login and owner forms forces Origin: null in Chromium.
    // Keep full origin validation and only permit a referrer for same-origin form actions.
    if (req.url === "/" || req.url === "/signin")
      res.setHeader("Referrer-Policy", "same-origin");
    const codes = [
      ...String(payload).matchAll(/<script>([\s\S]*?)<\/script>/g),
    ].map(
      (m) =>
        "'sha256-" +
        createHash("sha256")
          .update(m[1].replace(/\r\n?/g, "\n"))
          .digest("base64") +
        "'",
    );
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; " +
        "script-src " +
        (codes.join(" ") || "'none'") +
        "; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self'; " +
        "font-src 'self' data:; connect-src 'none'; worker-src blob:; form-action 'self'",
    );
  }
  let out = bytes;
  if (kind === "mp4" || kind === "pdf") {
    res.setHeader("Accept-Ranges", "bytes");
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      const start = match?.[1]
        ? Number(match[1])
        : Math.max(0, bytes.length - Number(match?.[2]));
      const end =
        match?.[1] && match[2]
          ? Math.min(bytes.length - 1, Number(match[2]))
          : bytes.length - 1;
      if (
        !match ||
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start > end ||
        (!match[1] && !match[2])
      ) {
        res.setHeader("Content-Range", "bytes */" + bytes.length);
        res.writeHead(416);
        return res.end();
      }
      out = bytes.subarray(start, end + 1);
      res.setHeader(
        "Content-Range",
        "bytes " + start + "-" + end + "/" + bytes.length,
      );
      status = 206;
    }
  }
  res.setHeader("Content-Length", out.length);
  res.writeHead(status);
  return res.end(req.method === "HEAD" ? undefined : out);
}
function redirect(res, cookie) {
  if (cookie) res.setHeader("Set-Cookie", cookie);
  res.writeHead(303, { Location: "/" });
  res.end();
}
export function handler({ config, openStore, env = {}, clock = Date.now }) {
  const owner = access(config, clock);
  return async function (req, res) {
    headers(res);
    const reply = (...args) => send(req, res, ...args);
    try {
      const path = req.url;
      if (
        !owner.valid(req) ||
        !path.startsWith("/") ||
        path.includes("?") ||
        path.length > 210
      )
        return reply(403, "Forbidden");
      const post = req.method === "POST";
      if (!post && path === "/health") return reply(204);
      if (post && path === "/signin") {
        let cookie;
        try {
          cookie = owner.login((await form(req)).get("key") ?? "");
        } catch {}
        return cookie ? redirect(res, cookie) : reply(401, login(true), "html");
      }
      const session = owner.auth(req);
      if (!session)
        return path === "/" && !post
          ? reply(200, login(), "html")
          : reply(401, "Sign in to the Growth Desk.");
      const { csrf } = session;
      const store = openStore(session.dataKey);
      if (post) {
        let valid = false;
        try {
          valid = (await form(req)).get("csrf") === csrf;
        } catch {}
        if (!valid) return reply(403, "Forbidden");
        if (path === "/logout") return redirect(res, owner.logout);
        if (path !== "/refresh") return reply(404, "Unavailable");
        if (!ready(env))
          return reply(
            503,
            "Read connections are unavailable. The previous report is unchanged.",
          );
        try {
          await refresh(store, env);
        } catch (err) {
          if (err instanceof Conflict)
            return reply(
              409,
              "A refresh is running or just finished. Return to the desk.",
            );
          return reply(
            503,
            "Refresh could not be confirmed. Return to the desk and check the last verified date.",
          );
        }
        return redirect(res);
      }
      if (path === "/")
        return reply(
          200,
          home(await latest(store), csrf, ready(env), clock()),
          "html",
        );
      const match = /^\/desk\/([a-f0-9]{64})\/([a-zA-Z0-9_.%/-]+)$/.exec(path);
      if (!match) return reply(404, "Unavailable");
      const [, id, value] = match;
      const name = value.replaceAll("%20", " ");
      if (
        !reportFile.test(name) &&
        !assetFile.test(name) &&
        name !== "Start here.html"
      )
        return reply(404, "Unavailable");
      const state = await store.state();
      if (!state || ![state.body.current, state.body.previous].includes(id))
        return reply(410, "Report retired. Return to the desk.");
      if (name === "Start here.html") return redirect(res);
      const report = verifyReport(await store.find("report", id));
      if (
        !Object.hasOwn(report.files, name) &&
        !Object.hasOwn(report.assets, name)
      )
        return reply(404, "Unavailable");
      const extension = name.split(".").at(-1);
      let data = report.files[name];
      if (data === undefined) {
        data = await store.find("asset", report.assets[name]);
        if (hash(data) !== report.assets[name]) throw Error();
        if (name === "social/index.html") data = social(data.toString("utf8"));
      }
      if (extension === "csv")
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="' + name + '"',
        );
      return reply(200, data, extension);
    } catch {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      return reply(
        503,
        "Private storage or report verification is unavailable.",
      );
    }
  };
}
