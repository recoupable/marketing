// Produce an isolated server directory from code only. No provider requests, credentials, or source snapshots.
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  readdirSync,
  rmSync,
  writeFileSync,
  mkdtempSync,
} from "node:fs";
import { resolve, dirname, join } from "node:path";
import { createHash } from "node:crypto";
import { parseArgs } from "node:util";
import assert from "node:assert/strict";
import { buildSync, version } from "esbuild";
import { privateRoot } from "../lib/gtm/privateRoot.ts";
import { revision } from "./service/contract.mjs";

const modules = [
  "access",
  "compute",
  "contract",
  "desk",
  "http",
  "intake-evidence",
  "pages",
  "rank",
  "run",
  "serve",
  "sources",
  "vault",
  "website",
];
const engine = resolve(import.meta.dirname, "..");
const source = resolve(engine, "../..");
const runtime = join(engine, "lib/gtm");
function loadedDependency(name) {
  const data = JSON.parse(
    readFileSync(join(engine, "node_modules", name, "package.json"), "utf8"),
  );
  assert.equal(data.name, name);
  assert(/^\d+\.\d+\.\d+$/.test(data.version));
  return data.version;
}
export function assemble({ resources, output }) {
  assert(resources && output);
  const desk = resolve(resources);
  assert.equal(realpathSync(desk), desk);
  const stat = lstatSync(desk);
  assert(stat.isDirectory() && (stat.mode & 0o777) === 0o700);
  const parent = privateRoot(output);
  assert.equal(process.versions.node.split(".")[0], "24");
  assert.equal(version, "0.27.7");
  const temp = mkdtempSync(join(parent, "service-"));
  function put(path, data) {
    assert(
      !path.startsWith("/") && !path.includes("..") && !path.includes("\\"),
    );
    const out = join(temp, path);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, data, { flag: "wx", mode: 0o600 });
  }
  function copy(from, to) {
    assert(lstatSync(from).isFile() && realpathSync(from) === from);
    put(to, readFileSync(from));
  }
  function browser(screen) {
    // Match the standalone engine archive, independent of the site's TypeScript config.
    const result = buildSync({
      tsconfigRaw: {},
      absWorkingDir: runtime,
      entryPoints: ["ui/" + screen + ".js"],
      platform: "browser",
      target: "es2022",
      format: "iife",
      bundle: true,
      write: false,
      charset: "utf8",
      legalComments: "none",
      logLevel: "silent",
    });
    assert(
      result.outputFiles.length === 1 &&
        !/<\/script/i.test(result.outputFiles[0].text),
    );
    return result.outputFiles[0].text;
  }
  try {
    const entryPoints = [
      "sources",
      "brief",
      "publishLocal",
      "tam/order",
      "tam/map",
      "storage",
      "website",
      "stripe",
    ].map((x) => "lib/gtm/" + x + ".ts");
    const hit = buildSync({
      absWorkingDir: engine,
      entryPoints,
      bundle: true,
      outdir: "_",
      platform: "node",
      target: "node24",
      format: "esm",
      write: false,
      metafile: true,
      packages: "external",
      logLevel: "silent",
    });
    const deps = Object.keys(hit.metafile.inputs);
    for (const f of deps) {
      assert(/^lib\/[a-zA-Z0-9/_.-]+\.ts$/.test(f));
      if (f === "lib/gtm/offlineScript.ts") continue;
      copy(join(engine, f), "engine/gtm/engine/" + f);
    }
    // Compile the two invariant, checked-in UI bundles once at packaging time. No platform-specific ABI in production.
    put(
      "engine/gtm/engine/lib/gtm/offlineScript.ts",
      'import {readFileSync} from "node:fs";\nexport function offlineScript(screen="workbench"){ if(!["workbench","tam"].includes(screen))throw Error(); return readFileSync(new URL("./ui/"+screen+".txt",import.meta.url),"utf8"); }\n',
    );
    for (const screen of ["workbench", "tam"])
      put("engine/gtm/engine/lib/gtm/ui/" + screen + ".txt", browser(screen));
    for (const name of [
      "workbench",
      "controls",
      "typography",
      "layout",
      "metrics",
      "data",
      "dialog",
      "tam",
      "responsive",
    ].map((n) => n + ".css"))
      copy(join(runtime, "ui", name), "engine/gtm/engine/lib/gtm/ui/" + name);
    copy(join(source, "lib/config.ts"), "engine/lib/config.ts");
    for (const group of ["evidence", "relationships", "decision-makers"]) {
      const path =
        "gtm/research/music-rights/companies/2026-09-13-music-executive-" +
        group +
        ".csv";
      copy(join(source, path), "engine/" + path);
    }
    // The installed TAM model and owner-specific dashboard projection are trusted executable adapters.
    // This is the only read of the operator's directory. Do not accept resource paths over HTTP.
    copy(join(desk, "graphed-tam/lib/score.mjs"), "map/lib/score.mjs");
    copy(join(desk, "measures.mjs"), "report/measures.mjs");
    copy(
      join(import.meta.dirname, "service/intake-evidence.mjs"),
      "report/intake-evidence.mjs",
    );
    for (const name of modules)
      copy(
        join(import.meta.dirname, "service", name + ".mjs"),
        "service/" + name + ".mjs",
      );
    const dependencies = Object.fromEntries(
      ["@vercel/blob", "zod", "csv-parse", "parse5"].map((name) => [
        name,
        loadedDependency(name),
      ]),
    );
    put(
      "package.json",
      JSON.stringify(
        {
          name: "recoup-growth-desk-service",
          version: "1.0.0",
          private: true,
          type: "module",
          engines: { node: "24.x" },
          scripts: { start: "node service/serve.mjs" },
          dependencies,
          imports: { "#gtm/*": "./engine/gtm/engine/lib/gtm/*" },
        },
        null,
        2,
      ) + "\n",
    );
    const lock = JSON.parse(
      readFileSync(new URL("./runtime-lock.json", import.meta.url), "utf8"),
    );
    assert.equal(lock.lockfileVersion, 3);
    assert.deepEqual(lock.packages[""].dependencies, dependencies);
    for (const [path, entry] of Object.entries(lock.packages))
      if (path) {
        assert(
          entry.resolved?.startsWith("https://registry.npmjs.org/") &&
            entry.integrity?.startsWith("sha512-") &&
            !entry.hasInstallScript,
        );
      }
    put("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
    const files = readdirSync(temp, { recursive: true })
      .sort()
      .filter((p) => lstatSync(join(temp, p)).isFile());
    const integrity = Object.fromEntries(
      files.map((path) => [
        path,
        createHash("sha256")
          .update(readFileSync(join(temp, path)))
          .digest("hex"),
      ]),
    );
    put(
      "release.json",
      JSON.stringify({ format: 1, engine: revision, integrity }, null, 2) +
        "\n",
    );
    return temp;
  } catch (error) {
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
}
if (import.meta.main) {
  process.umask(0o077);
  const { values } = parseArgs({
    options: { resources: { type: "string" }, output: { type: "string" } },
  });
  try {
    const location = assemble(values);
    console.log(
      "Private server staged under the output directory in " +
        location.split("/").at(-1),
    );
  } catch {
    console.error(
      "Check the private source adapters, output directory, installed dependencies and Node version.",
    );
    process.exitCode = 1;
  }
}
