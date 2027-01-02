import { readFileSync } from "node:fs";
import { demo } from "../demo.ts";
import { requestSchema } from "../operations.ts";
import { inspectMeta } from "../inspectMeta.ts";
import { validate } from "../normalize.ts";
import type { Store } from "../storage.ts";
import type { command } from "./args.ts";
type Options = NonNullable<ReturnType<typeof command>>;
export function init(dir: Store) {
  if (dir.has("input.json")) throw Error("Workspace is already initialized");
  dir.save("input.json", {
    includeResearch: true,
    priority: "music",
    accounts: [],
    contacts: [],
    signals: [],
    events: [],
    performance: [],
  });
  console.log("Created private input.json");
  return;
}

export function setup(dir: Store, { cmd, o, asOf }: Options) {
  if (cmd === "demo") demo(dir, asOf);
  if (!dir.has("input.json"))
    throw Error("Initialize the private directory or supply input.json first.");
  const request =
    cmd === "plan" || cmd === "inspect"
      ? validate(requestSchema, dir.get(o.file!), "Request")
      : undefined;
  let batch: unknown;
  if (cmd === "review") {
    try {
      batch = JSON.parse(readFileSync(o.file!, "utf8"));
    } catch {
      throw Error("Cannot read review file");
    }
  }

  return { request, batch };
}
export async function inspect(
  dir: Store,
  request: ReturnType<typeof setup>["request"],
) {
  if (
    dir.has("demo.json") ||
    !request ||
    !("version" in request) ||
    !("account" in request)
  )
    throw Error("Use a Meta request in a non-demo directory");
  dir.save(
    "inspection.json",
    await inspectMeta(request, process.env.GTM_META_READ_TOKEN || ""),
  );
  console.log("Verified Meta snapshot in inspection.json");
  return;
}
