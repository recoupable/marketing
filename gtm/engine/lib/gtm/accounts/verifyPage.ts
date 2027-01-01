import { parse, type DefaultTreeAdapterMap } from "parse5";
import { publicPage } from "../publicPage.ts";
import { key } from "../normalize.ts";
import type { Account } from "../schema.ts";
import type { Check } from "../evidence.ts";
const text = (s: string) =>
  key(s)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function visibleHTML(html: string) {
  const words: string[] = [];
  const stack: DefaultTreeAdapterMap["node"][] = [parse(html)];
  while (stack.length) {
    const node = stack.pop()!;
    if (
      "tagName" in node &&
      (["head", "script", "style", "noscript", "template", "svg"].includes(
        node.tagName,
      ) ||
        node.attrs.some(
          (x) =>
            x.name === "hidden" ||
            (x.name === "style" &&
              /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\b/i.test(
                x.value.replace(/\/\*[^]*?\*\//g, ""),
              )) ||
            (x.name === "aria-hidden" && x.value === "true"),
        ))
    )
      continue;
    if (node.nodeName === "#text" && "value" in node) words.push(node.value);
    if ("childNodes" in node)
      for (let i = node.childNodes.length - 1; i >= 0; i--)
        stack.push(node.childNodes[i]);
  }
  return " " + text(words.join(" ")) + " ";
}
const max = 2_000_000;
export async function read(
  a: Account,
  fetcher: typeof fetch,
): Promise<Check["state"]> {
  const quote = text(a.fact);
  if (quote.length < 24) return "review";
  let url = new URL(a.source);
  for (let step = 0; step <= 2; step++) {
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.hostname.replace(/^www\./, "") !== a.domain ||
      !publicPage(url) ||
      /\.pdf$/i.test(url.pathname)
    )
      return "review";
    const r = await fetcher(url, {
      headers: { accept: "text/html" },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel();
      const next = r.headers.get("location");
      if (!next) return "unavailable";
      url = new URL(next, url);
      continue;
    }
    if (
      !r.ok ||
      !r.body ||
      !/^text\/html\b/i.test(r.headers.get("content-type") || "") ||
      Number(r.headers.get("content-length")) > max
    ) {
      await r.body?.cancel();
      return "unavailable";
    }
    const reader = r.body.getReader(),
      decoder = new TextDecoder();
    let html = "",
      size = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > max) {
        await reader.cancel();
        return "review";
      }
      html += decoder.decode(chunk.value, { stream: true });
    }
    const body = visibleHTML(html + decoder.decode());
    return body.includes(" " + quote + " ") ? "current" : "changed";
  }
  return "review";
}
