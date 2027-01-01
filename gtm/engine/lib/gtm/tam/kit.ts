import { mkdtempSync, realpathSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export interface Database {
  DATA_DIR: string;
  open(): Promise<unknown>;
  close(): Promise<void>;
  insert(
    table: "workspaces" | "accounts" | "segments" | "signals",
    fields: Record<string, unknown>,
  ): Promise<number>;
  count(sql: string): Promise<number>;
  spent(where: string, id: number): Promise<number>;
  workspace(id: number): Promise<{ id: number }>;
}
export interface NativeRow {
  domain: string;
  id: number;
  rank: number;
  heat: number;
  priority: number;
  fit: number;
  tier: string;
  quadrant: string;
  industry: string;
  name: string;
}
interface Views {
  listAccounts(
    ws: { id: number },
    options: { limit: number; offset: number },
  ): Promise<{
    total: number;
    rows: NativeRow[];
  }>;
  accountDetail(
    ws: { id: number },
    id: number,
  ): Promise<{ domain: string } | undefined>;
}
export interface Model {
  heatLabel(heat: number): string;
  priorityOf(fit: number, heat: number): number;
}
// Isolate the kit's dynamic imports and cached connection in one CLI process.
export async function kit(directory: string, app: string) {
  if (
    process.env.DATABASE_URL ||
    !app ||
    !existsSync(join(app, "lib", "views.mjs"))
  )
    throw Error(
      "Set GTM_TAM_APP to the trusted TAM Map application with local dependencies and unset DATABASE_URL.",
    );
  const root = realpathSync(resolve(app));
  const output = mkdtempSync(join(directory, "graphed-"));
  process.env.PGLITE_DIR = join(output, "pglite");
  process.env.TAM_DATA = output;
  const load = (file: string) =>
    import(pathToFileURL(join(root, "lib", file + ".mjs")).href);

  const db: Database = await load("db");
  if (db.DATA_DIR !== output)
    throw Error(
      "TAM Map requires an isolated local directory and a fresh process",
    );
  const view: Views = await load("views"),
    model: Model = await load("score");
  return { db, view, model, output };
}
