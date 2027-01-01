import { plan } from "./plan.ts";
import { operations, type Receipt } from "./operations.ts";
import { hash } from "./normalize.ts";
import { preflight } from "./delivery/preflight.ts";
import { bodyFor } from "./delivery/bodyFor.ts";
import { providerReference } from "./delivery/providerReference.ts";
import type { Brief } from "./brief.ts";
import type { Store } from "./storage.ts";
import type { Sources, Env } from "./sources.ts";

// Run under the directory lock. No retries after a write starts, even on timeout or an invalid provider response.
export async function deliver(
  dir: Store,
  b: Brief,
  src: Sources,
  raw: unknown,
  approval: string,
  env: Env,
  fetcher: typeof fetch = fetch,
  now = new Date(),
) {
  const log = operations(dir);
  const p = plan(raw, b, src, log, now),
    r = p.request;
  const preview = dir.has("preview.json") ? dir.get("preview.json") : null;
  if (
    !approval ||
    approval !== p.version ||
    hash(preview) !== hash(p) ||
    p.blockers.length
  )
    throw Error(
      "A matching, eligible preview and its exact approval are required",
    );

  const headers = await preflight(p, src, env, fetcher);
  const body = bodyFor(p, dir, headers);
  const receipt: Receipt = {
    key: p.key,
    version: p.version,
    actor: r.actor,
    action: r.action,
    tag: p.tag,
    content: p.content,
    context: p.context,
    target: p.target,
    state: "started",
    at: now.toISOString(),
  };
  // Write-ahead receipt and immutable private request identify crash/uncertainty windows.
  const audit = "operation-" + p.version + ".json";
  dir.save(audit, p);
  log.push(receipt);
  dir.save("operations.json", log);
  try {
    if (r.action === "export") {
      dir.save(p.file, String(p.payload.csv));
      receipt.reference = p.file;
    } else {
      const res = await fetcher(p.destination, {
        method: "POST",
        headers,
        body,
        redirect: "error",
        signal: AbortSignal.timeout(90000),
      });
      if (!res.ok) throw Error("Provider refused request");
      const result: unknown = await res.json();

      receipt.reference = providerReference(p, b, dir, result, now);
    }
    receipt.state = "accepted";
    dir.save("operations.json", log);
    return { action: receipt.action, state: receipt.state };
  } catch {
    receipt.state = "uncertain";
    dir.save("operations.json", log);
    throw Error(
      "Operation uncertain. Reconcile the provider and private receipt. No automatic retry.",
    );
  }
}
