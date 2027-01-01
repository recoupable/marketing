import {
  chmodSync,
  closeSync,
  existsSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { basename, dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

// Restrict state to ignored/private directories. No paid operation can use a browser-controlled path.
export function storage(path: string) {
  const candidate = resolve(path);
  const ancestor = (p: string): string =>
    existsSync(p) ? p : ancestor(dirname(p));
  const existing = ancestor(candidate);
  if (lstatSync(existing).isSymbolicLink())
    throw Error("Choose a private directory without symlinks");
  let inGit = false;
  try {
    inGit =
      execFileSync(
        "git",
        ["-C", existing, "rev-parse", "--is-inside-work-tree"],
        { stdio: ["ignore", "pipe", "ignore"] },
      )
        .toString()
        .trim() === "true";
  } catch {
    /* standalone directory */
  }
  if (inGit) {
    try {
      execFileSync(
        "git",
        ["-C", existing, "check-ignore", "-q", join(candidate, "private.json")],
        { stdio: "ignore" },
      );
    } catch {
      throw Error("State directory must be ignored by Git. Try runs/work.");
    }
  }
  mkdirSync(candidate, { recursive: true, mode: 0o700 });
  const root = realpathSync(candidate);
  if ((lstatSync(root).mode & 0o077) !== 0)
    throw Error("Use a dedicated private directory with mode 0700");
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
      writeFileSync(
        temp,
        typeof val === "string" ? val : JSON.stringify(val, null, 2) + "\n",
        { flag: "wx", mode: 0o600 },
      );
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
