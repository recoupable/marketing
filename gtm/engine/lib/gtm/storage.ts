import {
  chmodSync,
  closeSync,
  existsSync,
  lstatSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { basename, join } from "node:path";
import { privateRoot } from "./privateRoot.ts";

export const serialized = (val: unknown) =>
  typeof val === "string" ? val : JSON.stringify(val, null, 2) + "\n";

// Restrict state to ignored/private directories. No paid operation can use a browser-controlled path.
export function storage(path: string) {
  const root = privateRoot(path);
  function file(name: string) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name) || basename(name) !== name)
      throw Error("Invalid output filename");
    const p = join(root, name);
    if (lstatSync(p, { throwIfNoEntry: false })?.isSymbolicLink())
      throw Error("Refusing linked state file");
    return p;
  }
  function save(name: string, val: unknown) {
    const p = file(name),
      temp = join(root, "." + randomUUID());
    try {
      writeFileSync(temp, serialized(val), { flag: "wx", mode: 0o600 });
      renameSync(temp, p);
      chmodSync(p, 0o600);
    } finally {
      rmSync(temp, { force: true });
    }
  }
  function get(name: string) {
    try {
      return JSON.parse(readFileSync(file(name), "utf8")) as unknown;
    } catch {
      throw Error("Cannot read " + name + " as JSON");
    }
  }
  async function lock<T>(operation: () => Promise<T>) {
    const p = file("operation.lock");
    let fd;
    try {
      fd = openSync(p, "wx", 0o600);
    } catch {
      throw Error(
        "Workspace is locked. Verify the previous process ended before removing operation.lock.",
      );
    }
    try {
      writeFileSync(fd, String(process.pid));
      return await operation();
    } finally {
      closeSync(fd);
      rmSync(p, { force: true });
    }
  }
  return {
    root,
    file,
    save,
    get,
    has: (name: string) => existsSync(file(name)),
    lock,
  };
}
export type Store = ReturnType<typeof storage>;
