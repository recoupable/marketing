import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { offlineScript } from "./offlineScript.ts";
export function offlinePage(
  screen: "tam" | "workbench",
  display: unknown,
  body: string,
) {
  const data = JSON.stringify(display)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026");
  const css = [
    "workbench",
    "controls",
    "typography",
    "layout",
    "metrics",
    "data",
    "dialog",
    ...(screen === "tam" ? ["tam"] : []),
    "responsive",
  ]
    .map((name) =>
      readFileSync(new URL("./ui/" + name + ".css", import.meta.url), "utf8"),
    )
    .join("\n");
  // Bundle only checked-in modules into one private scope so the user can
  // open a file URL offline with a strict content hash and no script loader.
  const js = offlineScript(screen);
  const digest = createHash("sha256").update(js).digest("base64");
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'sha256-" +
    digest +
    "'; style-src 'unsafe-inline'; media-src 'self' file:; img-src 'self' file: data:; base-uri 'none'; form-action 'none'\">" +
    '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer">' +
    "<title>Recoup · " +
    (screen === "tam" ? "Graphed research" : "Growth desk") +
    "</title><style>" +
    css +
    "</style><body>" +
    body +
    '<aside id="notice" aria-live="polite"></aside><script id="data" type="application/json">' +
    data +
    "</script><script>" +
    js +
    "</script></body></html>"
  );
}
