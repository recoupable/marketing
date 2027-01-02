import { z } from "zod";
import { verifyCompany } from "../posts.ts";
import { validate } from "../normalize.ts";
import { inspectMeta } from "../inspectMeta.ts";
import { checkPlacement } from "../checkPlacement.ts";
import type { Sources, Env } from "../sources.ts";

import type { Plan } from "../plan.ts";
export async function preflight(
  p: Plan,
  src: Sources,
  env: Env,
  fetcher: typeof fetch,
) {
  const r = p.request;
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
  return headers;
}
