import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { verifyCompany, postReceipt } from "./posts.ts";
import { plan } from "./plan.ts";
import { operations, type Receipt } from "./operations.ts";
import { hash, validate } from "./normalize.ts";
import { inspectMeta } from "./inspectMeta.ts";
import { checkPlacement } from "./checkPlacement.ts";
import type { Brief } from "./brief.ts";
import type { Store } from "./storage.ts";
import type { Sources, Env } from "./sources.ts";

const numeric = z.string().regex(/^\d+$/);
const address = z.email();
const row = z.looseObject({
  success: z.boolean(),
  data: z.unknown().optional(),
});
function candidate(raw: unknown, domain: string) {
  const result = validate(
    z.union([
      z.array(row),
      z.object({ results: z.array(row) }).transform((r) => r.results),
      z.object({ data: z.array(row) }).transform((r) => r.data),
    ]),
    raw,
    "Enrichment response",
  );
  if (result.length !== 1) throw Error("Expected one enrichment result");
  const r = result[0],
    out = new Set<string>();
  if (r.success)
    for (const x of Array.isArray(r.data) ? r.data : [r.data]) {
      if (!x || typeof x !== "object") continue;
      const data = x as Record<string, unknown>;
      const choices = [
        data.work_email,
        data.email,
        ...(Array.isArray(data.work_emails) ? data.work_emails : []),
      ];
      for (const e of choices) {
        const v = address.safeParse(e);
        if (v.success && v.data.toLowerCase().endsWith("@" + domain))
          out.add(v.data.toLowerCase());
      }
    }
  return {
    resolved: r.success,
    candidate: out.size === 1 ? [...out][0] : undefined,
    ambiguous: out.size > 1,
  };
}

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
  const need = (k: string) => {
    if (!env[k]) throw Error("Missing " + k);
    return env[k]!;
  };
  const attio = r.action === "task" || r.action === "admit";
  const isMeta = r.action.startsWith("meta-");
  const token = attio
    ? need(
        r.action === "task" && r.workspace === "sales"
          ? "GTM_SALES_WRITE_TOKEN"
          : "GTM_TEAM_WRITE_TOKEN",
      )
    : r.action === "post"
      ? need("GTM_POSTBRIDGE_WRITE_TOKEN")
      : r.action === "email"
        ? need("GTM_RESEND_TOKEN")
        : r.action === "enrich"
          ? need("GTM_GETLEADS_TOKEN")
          : isMeta
            ? need("GTM_META_WRITE_TOKEN")
            : "";
  const headers: Record<string, string> = { Authorization: "Bearer " + token };
  if (r.action === "post")
    await verifyCompany(r, need("GTM_POSTBRIDGE_COMPANY_ID"), token, fetcher);
  if (attio) {
    // Only a fresh, successful read in this very invocation can authorize a CRM mutation.
    if (!src.staged.has("team.json") || !src.staged.has("sales.json"))
      throw Error("Refresh both workspaces in the same call");
    const who = await fetcher("https://api.attio.com/v2/self", {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!who.ok) throw Error("Attio write identity unavailable");
    const identity = validate(
      z.object({ workspace_id: z.string(), workspace_slug: z.string() }),
      await who.json(),
      "Attio actor",
    );
    if (
      identity.workspace_id !== p.context.workspaceId ||
      identity.workspace_slug !== p.context.workspace
    )
      throw Error("Unexpected Attio write workspace");
  }
  if ("version" in r && "account" in r)
    checkPlacement(p, await inspectMeta(r, token, fetcher));
  let body: BodyInit;
  if (p.file && isMeta) {
    const bytes = readFileSync(dir.file(p.file));
    if (createHash("sha256").update(bytes).digest("hex") !== p.payload.sha256)
      throw Error("Reviewed media has changed");
    const form = new FormData();
    const video = r.action === "meta-video";
    form.set(
      video ? "source" : "filename",
      new Blob([new Uint8Array(bytes)], {
        type: video ? "video/mp4" : "image/png",
      }),
      p.file,
    );
    body = form;
  } else if (isMeta) {
    body = new URLSearchParams(
      Object.entries(p.payload).map(([k, v]) => [
        k,
        typeof v === "string" ? v : JSON.stringify(v),
      ]),
    );
  } else {
    body = JSON.stringify(p.payload);
    headers["Content-Type"] = "application/json";
    if (r.action === "email") headers["Idempotency-Key"] = "recoup-" + p.key;
  }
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
      if (r.action === "task")
        receipt.reference = validate(
          z.object({ data: z.object({ id: z.object({ task_id: z.uuid() }) }) }),
          result,
          "Attio task",
        ).data.id.task_id;
      else if (r.action === "admit") {
        const entry = validate(
          z.object({
            data: z.object({
              id: z.object({ entry_id: z.uuid() }),
              parent_record_id: z.string(),
            }),
          }),
          result,
          "Attio admission",
        ).data;
        if (!p.target.endsWith("/" + entry.parent_record_id))
          throw Error("Record mismatch");
        receipt.reference = entry.id.entry_id;
      } else if (r.action === "post")
        receipt.reference = postReceipt(result, r, String(p.payload.caption));
      else if (r.action === "email")
        receipt.reference = validate(
          z.object({ id: z.uuid() }),
          result,
          "Resend response",
        ).id;
      else if (r.action === "enrich") {
        const pick = candidate(result, p.target);
        receipt.reference = "candidate-" + p.version + ".json";
        dir.save(receipt.reference, {
          ...pick,
          account: r.account,
          name: r.name,
          domain: p.target,
          provider: "getleads",
          at: now.toISOString(),
          verificationRequired: true,
        });
      } else if (r.action === "meta-poster") {
        const images = validate(
          z.object({
            images: z.record(
              z.string(),
              z.object({ hash: z.string().regex(/^[a-f0-9]{16,64}$/i) }),
            ),
          }),
          result,
          "Poster",
        ).images;
        if (Object.values(images).length !== 1)
          throw Error("Unexpected image result");
        receipt.reference = Object.values(images)[0].hash;
      } else if (r.action === "meta-match") {
        const reply = validate(
          z.object({
            audience_id: z.coerce.string(),
            num_received: z.number(),
            num_invalid_entries: z.number(),
          }),
          result,
          "Meta audience",
        );
        if (
          reply.audience_id !== r.audience ||
          reply.num_invalid_entries !== 0 ||
          reply.num_received !==
            b.lists.matches.find((m) => m.channel === "meta")!.count
        )
          throw Error("Reconcile audience upload");
        receipt.reference = reply.audience_id;
      } else if (r.action === "meta-pause" || r.action === "meta-launch") {
        validate(z.object({ success: z.literal(true) }), result, "Meta status");
        receipt.reference = r.ad;
      } else
        receipt.reference = validate(
          z.object({ id: numeric }),
          result,
          "Media or ad",
        ).id;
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
