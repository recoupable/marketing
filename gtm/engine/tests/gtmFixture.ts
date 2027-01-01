import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { storage } from "../lib/gtm/storage.ts";
import { demo } from "../lib/gtm/demo.ts";
import { sources } from "../lib/gtm/sources.ts";
import { brief } from "../lib/gtm/brief.ts";

export const today = "2026-11-20",
  now = new Date(today + "T13:00:00Z");
export const env = {
  GTM_TEAM_WORKSPACE: "demo-team",
  GTM_SALES_WORKSPACE: "demo-sales",
};
export const reason = { actor: "Reviewer", reason: "Approved example only" };
export const uuid = "4552373c-155a-4eb7-9340-e5a31303c197";
export const response = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
export function scratch(t: TestContext) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), "gtm-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return storage(root);
}
export async function fixture(t: TestContext) {
  const dir = scratch(t);
  demo(dir, today, false);
  // Simulated provider tests deliberately use synthetic snapshots, temporary files and an injected fetch implementation.
  const src = await sources(dir, today, {}, env, now);
  src.health.demo = false;
  const b = await brief(dir, src);
  return { dir, src, b };
}
