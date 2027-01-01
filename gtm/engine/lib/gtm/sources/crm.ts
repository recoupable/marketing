import { readCrmImportExclusions } from "../../readCrmImportExclusions.ts";
import { readAttio } from "../attio.ts";
import { checkSnapshot } from "../snapshots.ts";
import { fresh } from "../normalize.ts";
import type { ReadContext } from "./context.ts";

export async function readCrm({
  flags,
  demo,
  dir,
  env,
  need,
  staged,
  now,
  asOf,
  get,
}: ReadContext) {
  const snapshots = [];
  for (const kind of ["team", "sales"] as const) {
    const file = kind + ".json",
      prefix = "GTM_" + kind.toUpperCase() + "_";
    if (flags.attio) {
      const snapshot = await readAttio(
        need(prefix + "WORKSPACE"),
        need(prefix + "TOKEN"),
        kind,
      );
      staged.set(file, { at: now.toISOString(), snapshot });
    }
    if (get(file) !== undefined)
      snapshots.push(
        checkSnapshot(
          get(file),
          kind,
          demo ? undefined : env[prefix + "WORKSPACE"],
        ),
      );
  }
  if (
    snapshots.length === 2 &&
    (snapshots[0].snapshot.workspaceId === snapshots[1].snapshot.workspaceId ||
      snapshots[0].snapshot.workspace === snapshots[1].snapshot.workspace)
  )
    throw Error("Expected distinct CRM workspaces");
  const registry = demo
    ? dir.file("exclusions.json")
    : env.CRM_IMPORT_EXCLUSIONS_FILE || dir.file("exclusions.json");
  const hasRegistry =
    !!(!demo && env.CRM_IMPORT_EXCLUSIONS_FILE) || dir.has("exclusions.json");
  const exclusions = hasRegistry
    ? await readCrmImportExclusions(registry)
    : new Set<string>();
  const crmCurrent =
    hasRegistry &&
    snapshots.length === 2 &&
    snapshots.every(({ snapshot: s, at }) => {
      const age = now.valueOf() - Date.parse(at);
      return (
        demo ||
        (s.workspace === env["GTM_" + s.kind.toUpperCase() + "_WORKSPACE"] &&
          age >= 0 &&
          age < 86400000 &&
          fresh(asOf, at, 1))
      );
    });
  return { snapshots, crmCurrent, hasRegistry, exclusions };
}
