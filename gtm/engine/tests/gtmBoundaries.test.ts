import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, symlinkSync, writeFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { scratch, today } from "./gtmFixture.ts";
import { storage } from "../lib/gtm/storage.ts";
import { website } from "../lib/gtm/website.ts";

test("private storage refuses symlink ancestors even when the chosen directory exists", (t) => {
  const { root } = scratch(t);
  mkdirSync(join(root, "real", "work"), { recursive: true, mode: 0o700 });
  symlinkSync(join(root, "real"), join(root, "alias"), "dir");
  for (const name of ["work", "later"])
    assert.throws(() => storage(join(root, "alias", name)), /symlink/);
});

test("ignoring one probe file is insufficient for private state inside Git", (t) => {
  const { root } = scratch(t);
  const state = join(root, "local");
  execFileSync("git", ["init", "-q", root]);
  writeFileSync(join(root, ".gitignore"), "private.json\n");
  assert.throws(() => storage(state), /ignored/);
  writeFileSync(join(root, ".gitignore"), "local/\n");
  assert.equal(storage(state).root, realpathSync(state));
  writeFileSync(join(state, "record.json"), "{}");
  execFileSync("git", ["-C", root, "add", "-f", "local/record.json"]);
  assert.throws(() => storage(state), /ignored/);
});

test("analytics supports scalar and named eventData without recording arbitrary text", async () => {
  const id = "e".repeat(64);
  const read = async (path: string) => {
    const by = new URL(path, "https://api.vercel.com").searchParams
      .getAll("by")
      .join();
    const base = { visitors: 1, count: 1 };
    const rows = [
      { ...base, eventName: "inquiry_submitted" },
      { ...base, eventName: "inquiry_failed" },
    ];
    if (by === "eventName") return { data: rows };
    if (by === "day,eventName")
      return {
        data: rows.map((x) => ({ ...x, timestamp: "2026-11-11T00:00:00Z" })),
      };
    if (by === "eventData/submission_id,requestPath")
      return { data: [{ ...base, eventData: id, requestPath: "/contact" }] };
    if (by === "eventData/source,eventName")
      return { data: rows.map((x) => ({ ...x, eventData: "/contact" })) };
    if (by === "eventData/reason,eventData/failure_kind")
      return {
        data: [
          {
            ...base,
            eventData: {
              reason: "rejected",
              failure_kind: "access_denied",
              other: "private",
            },
          },
        ],
      };
    return { data: [] };
  };
  const w = await website("prj_demo", "team_demo", today, read);
  assert.equal(w.receipts[0]?.id, id);
  assert.equal(w.forms[0]?.path, "/contact");
  assert.equal(w.failures[0].detail, "access_denied");
  assert.ok(!JSON.stringify(w).includes("private"));
});
