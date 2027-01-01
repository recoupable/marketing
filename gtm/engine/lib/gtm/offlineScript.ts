import { buildSync } from "esbuild";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Keep file:// navigation offline. Only the checked-in browser entry is
// compiled. Its digest authorizes one script and the snapshot stays data.
type Screen = "tam" | "workbench";
const built = new Map<Screen, string>();
export function offlineScript(screen: Screen = "workbench") {
  const script = built.get(screen);
  if (script !== undefined) return script;
  const result = buildSync({
    absWorkingDir: dirname(fileURLToPath(import.meta.url)),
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
  const text = result.outputFiles[0].text;
  if (result.outputFiles.length !== 1 || /<\/script/i.test(text))
    throw Error("Unsafe offline script output");
  built.set(screen, text);
  return text;
}
