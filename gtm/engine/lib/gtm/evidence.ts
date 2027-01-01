import { parse, type DefaultTreeAdapterMap } from "parse5";
import { z } from "zod";
import { hash, key, validate } from "./normalize.ts";
import { accountSchema, type Account } from "./schema.ts";

const entry = z.strictObject({
  domain: accountSchema.shape.domain,
  source: accountSchema.shape.source,
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  state: z.enum(["current", "changed", "review", "unavailable"]),
  checked: z.iso.date(),
});
export const evidenceSchema = z.array(entry);
type Check = z.output<typeof entry>;
const identity = (a: Account) =>
  hash([a.domain, a.name, a.segment, a.fact, a.source, a.status, a.checked]);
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
async function read(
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
      url.search ||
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

// The caller supplies only the fixed public evidence CSV, never arbitrary CRM/import URLs.
// Recheck the exact business description. No event, buyer role, audience grant or customer state is inferred.
export async function checkEvidence(
  ledger: Account[],
  asOf: string,
  fetcher: typeof fetch = fetch,
) {
  const queue = ledger.filter(
    (a) =>
      a.status === "verified" && ["funds", "rightsholders"].includes(a.segment),
  );
  const result: Check[] = [];
  async function worker() {
    while (queue.length) {
      const a = queue.shift()!;
      let state: Check["state"] = "unavailable";
      try {
        state = await read(a, fetcher);
      } catch {
        /* An unreachable or unreadable page cannot renew evidence. */
      }
      result.push({
        domain: a.domain,
        source: a.source,
        fingerprint: identity(a),
        checked: asOf,
        state,
      });
    }
  }
  await Promise.all(Array.from({ length: 3 }, worker));
  return result.sort((a, b) => a.domain.localeCompare(b.domain));
}
export function applyEvidence(
  ledger: Account[],
  snapshot: unknown,
  asOf: string,
) {
  const checks = validate(evidenceSchema, snapshot, "Company evidence");
  if (new Set(checks.map((x) => x.fingerprint)).size !== checks.length)
    throw Error("Duplicate company checks");
  let renewed = 0;
  for (const a of ledger) {
    const c = checks.find((x) => x.fingerprint === identity(a));
    if (
      !c ||
      c.domain !== a.domain ||
      c.source !== a.source ||
      c.state !== "current" ||
      c.checked > asOf ||
      c.checked < a.checked
    )
      continue;
    a.checked = c.checked;
    renewed++;
  }
  return {
    checked: checks.length,
    renewed,
    changed: checks.filter((r) => r.state === "changed").length,
    unavailable: checks.filter((r) => r.state === "unavailable").length,
    manual: checks.filter((r) => r.state === "review").length,
    asOf: checks
      .map((c) => c.checked)
      .sort()
      .at(-1),
  };
}
