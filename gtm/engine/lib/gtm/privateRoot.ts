import { existsSync, lstatSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
export function privateRoot(path: string) {
  const candidate = resolve(path);
  const ancestor = (p: string): string =>
    existsSync(p) ? p : ancestor(dirname(p));
  const existing = ancestor(candidate);
  if (
    lstatSync(existing).isSymbolicLink() ||
    realpathSync(existing) !== existing
  )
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
    // A missing Git executable or a failed repository check must not turn
    // versioned storage into an apparently standalone workspace.
    for (let parent = existing; ; parent = dirname(parent)) {
      if (existsSync(resolve(parent, ".git")))
        throw Error("Unable to verify the directory is ignored by Git");
      if (dirname(parent) === parent) break;
    }
  }
  if (inGit) {
    try {
      execFileSync(
        "git",
        ["-C", existing, "check-ignore", "-q", "--", candidate + sep],
        { stdio: "ignore" },
      );
      if (
        execFileSync(
          "git",
          ["-C", existing, "ls-files", "-z", "--", candidate + sep],
          { stdio: ["ignore", "pipe", "ignore"] },
        ).length
      )
        throw Error("Tracked files in private state");
    } catch {
      throw Error("State directory must be ignored by Git. Try runs/work.");
    }
  }
  mkdirSync(candidate, { recursive: true, mode: 0o700 });
  const root = realpathSync(candidate);
  if (root !== candidate)
    throw Error("Choose a private directory without symlinks");
  if ((lstatSync(root).mode & 0o777) !== 0o700)
    throw Error("Use a dedicated private directory with mode 0700");

  return root;
}
