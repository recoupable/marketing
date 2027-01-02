import { fork } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { hash, verifySeed, verifyReport, assetFile } from "./contract.mjs";
export const names = [
  "GTM_TEAM_TOKEN",
  "GTM_SALES_TOKEN",
  "GTM_STRIPE_READ_TOKEN",
  "GTM_VERCEL_READ_TOKEN",
];
export const stages = [
  "inputs",
  "agreements",
  "access",
  "website",
  "sources",
  "analysis",
  "map",
  "scorecard",
  "verification",
  "timeout",
  "storage",
];
export class RunError extends Error {
  constructor(stage) {
    super(stages.includes(stage) ? stage : "verification");
  }
}
export function ready(env) {
  return (
    names.every((k) => env[k]?.trim()) &&
    env.GTM_TEAM_TOKEN !== env.GTM_SALES_TOKEN &&
    /^rk_live_[A-Za-z0-9]{12,}$/.test(env.GTM_STRIPE_READ_TOKEN)
  );
}
export async function run({
  seed,
  asset,
  mode = "live",
  env = {},
  diagnostics = false,
  timeout = 480000,
}) {
  const offline = mode === "rehearsal";
  if (!offline && (mode !== "live" || !ready(env)))
    throw new RunError("access");
  const base = realpathSync(tmpdir());
  const root = mkdtempSync(join(base, "growth-"));
  let stage = "inputs";
  try {
    verifySeed(seed, offline);
    writeFileSync(join(root, "seed.json"), JSON.stringify(seed), {
      flag: "wx",
      mode: 0o600,
    });
    for (const [file, digest] of Object.entries(seed.assets)) {
      if (!assetFile.test(file) || file.includes("/") || file.endsWith(".pdf"))
        continue;
      const data = await asset(file, digest);
      assert(Buffer.isBuffer(data) && hash(data) === digest);
      writeFileSync(join(root, file), data, { flag: "wx", mode: 0o600 });
    }
    const vars = offline
      ? { LOCAL_DIAGNOSTICS: diagnostics ? "1" : "0" }
      : Object.fromEntries(names.map((k) => [k, env[k]]));
    await new Promise((ok, fail) => {
      const proc = fork(new URL("./compute.mjs", import.meta.url), [mode], {
        cwd: root,
        stdio: ["ignore", "ignore", "ignore", "ipc"],
        execArgv: ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON"],
        env: {
          ...vars,
          HOME: root,
          TMPDIR: root,
          PATH: "/usr/bin:/bin",
          TZ: "UTC",
        },
      });
      const limit = setTimeout(() => {
        stage = "timeout";
        proc.kill("SIGKILL");
      }, timeout);
      proc.on("message", (m) => {
        if (stages.includes(m.stage) && stage !== "timeout") stage = m.stage;
        if (offline && diagnostics && m.trace)
          console.error("Rehearsal location", m.trace);
      });
      proc.once("error", () => {
        clearTimeout(limit);
        fail(new RunError(stage));
      });
      proc.once("close", (code) => {
        clearTimeout(limit);
        if (code === 0) ok();
        else fail(new RunError(stage));
      });
    });
    stage = "verification";
    const result = JSON.parse(readFileSync(join(root, "result.json")));
    verifyReport(result.report);
    assert.equal(result.report.status.mode, mode);
    return result;
  } catch {
    throw new RunError(stage);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
