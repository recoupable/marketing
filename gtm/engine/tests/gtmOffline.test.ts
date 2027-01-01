import test from "node:test";
import { createHash } from "node:crypto";
import { Script } from "node:vm";
import { offlineScript } from "../lib/gtm/offlineScript.ts";
import assert from "node:assert/strict";
import { readFileSync, statSync, symlinkSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { brief } from "../lib/gtm/brief.ts";
import { storage } from "../lib/gtm/storage.ts";
import { demo } from "../lib/gtm/demo.ts";
import { research } from "../lib/gtm/research.ts";
import { sources } from "../lib/gtm/sources.ts";
import { csv, rows, domain } from "../lib/gtm/normalize.ts";
import { workbench } from "../lib/gtm/workbench.ts";
import { inputSchema } from "../lib/gtm/schema.ts";
import { fixture, scratch, today, env, now } from "./gtmFixture.ts";

const invoke = (...args: string[]) =>
  spawnSync(
    process.execPath,
    [
      "--import",
      fileURLToPath(new URL("./noNetwork.mjs", import.meta.url)),
      fileURLToPath(new URL("../scripts/gtm.ts", import.meta.url)),
      ...args,
    ],
    { env: { PATH: process.env.PATH }, encoding: "utf8" },
  );

test("fresh, offline demo runs the whole lifecycle deterministically and keeps identities out of stdout", (t) => {
  const d = scratch(t);
  const flags = ["--dir", d.root, "--as-of", today];
  const a = invoke("demo", ...flags);
  assert.equal(a.status, 0, a.stderr);
  assert.doesNotMatch(a.stdout, /Orchard|June|@|\.example/);
  const first = readFileSync(d.file("workbench.html"), "utf8");
  const data = JSON.parse(readFileSync(d.file("brief.json"), "utf8"));
  const files = JSON.parse(readFileSync(d.file("status.json"), "utf8")).files;
  assert.ok(files["brief.json"] && files["workbench.html"]);
  for (const [name, digest] of Object.entries(files))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(d.file(name)))
        .digest("hex"),
      digest,
      name,
    );
  assert.equal(data.counts.domains, 2);
  assert.equal(data.media.length, 0);
  assert.equal(data.funnel.campaigns[0].qualified, 1);
  assert.equal(data.funnel.campaigns[0].net, 100000);
  assert.equal(data.signed.totals[0].mrr, 125000);
  assert.equal(data.signed.totals[0].arr, 1500000);
  assert.equal(data.funnel.campaigns[0].mrr, 125000);
  assert.equal(data.funnel.campaigns[0].arr, 1500000);
  const register = rows(readFileSync(d.file("campaign-results.csv"), "utf8"), [
    "annualized_arr_minor",
  ]);
  assert.equal(register[0].annualized_arr_minor, "1500000");
  assert.equal(data.funnel.campaigns[0].roas, 5);
  assert.equal(data.funnel.events, 10);
  assert.equal(
    data.lists.matches.find((m: { channel: string }) => m.channel === "meta")
      .count,
    1,
  );
  assert.equal(
    data.lists.matches.find((m: { channel: string }) => m.channel === "google")
      .count,
    0,
  );
  assert.equal(data.lists.selected.length, 1);
  assert.equal(data.assets.length, 10);
  assert.equal(invoke("build", ...flags).status, 0);
  assert.equal(readFileSync(d.file("workbench.html"), "utf8"), first);
  assert.equal(statSync(d.file("brief.json")).mode & 0o077, 0);
  assert.equal(invoke("demo", ...flags).status, 1);
  assert.equal(invoke("refresh", "--attio", "--dir", d.root).status, 1);
});
test("CLI denies ambiguous flags, demo actions and missing requests", (t) => {
  const d = scratch(t);
  demo(d, today);
  assert.equal(invoke("--help").status, 0);
  for (const args of [
    ["plan", "--aply"],
    ["plan", "--apply"],
    ["build", "--approve", "a".repeat(64)],
    ["project", "--apply", "--approve", "f".repeat(64)],
    ["refresh"],
    ["build", "--jobs"],
    ["plan", "--file", "../no.json"],
    ["read"],
  ]) {
    assert.equal(invoke(...args, "--dir", d.root).status, 1);
  }
  d.save("action.json", {
    actor: "Operator",
    reason: "Example only",
    action: "export",
    audience: "company-list",
  });
  assert.equal(
    invoke(
      "plan",
      "--dir",
      d.root,
      "--file",
      "action.json",
      "--apply",
      "--approve",
      "a".repeat(64),
    ).status,
    1,
  );
  assert.equal(d.has("operations.json"), false);
});
test("research-only workflow loads public evidence and domain exclusions without a CRM token", async (t) => {
  const dir = scratch(t);
  dir.save("input.json", {});
  const src = await sources(dir, today, {}, {});
  const b = await brief(dir, src);
  assert.ok(b.map.accounts.length >= 200);
  assert.ok(src.data.links.length > 0);
  assert.ok(b.map.accounts.some((a) => a.status === "hold" && a.suppressed));
  assert.equal(b.drafts.length, 0);
  assert.equal(b.lists.selected.length, 0);
  assert.equal(b.health.crmCurrent, false);
  assert.equal(b.overlap, null);
});
test("state is private, ignores links, serializes operations, survives a failed build", async (t) => {
  const dir = scratch(t);
  assert.throws(
    () => storage(fileURLToPath(new URL("../lib", import.meta.url))),
    /ignored/,
  );
  assert.throws(() => dir.file("../outside"));
  const link = dir.file("input.json");
  symlinkSync(dir.file("secret"), link);
  assert.throws(() => dir.save("input.json", "no"));
  rmSync(link);
  await assert.rejects(
    dir.lock(async () => {
      await assert.rejects(
        dir.lock(async () => {}),
        /locked/,
      );
      throw Error("fixture");
    }),
    /fixture/,
  );
  assert.equal(dir.has("operation.lock"), false);
  assert.throws(() => dir.save("unsafe/name", {}));
  dir.save("input.json", { contacts: [{ email: "private@bad.example" }] });
  await assert.rejects(
    sources(dir, today, {}, {}),
    (e) => e instanceof Error && !e.message.includes("private@"),
  );
});
test("CSV keeps labels safe and invalid websites cannot become company identities", () => {
  assert.deepEqual(
    rows('name,field\n"hello, world","three ""quotes"""\n', ["field"]),
    [{ name: "hello, world", field: 'three "quotes"' }],
  );
  assert.throws(() => rows("a,a\n1,2", ["a"]));
  assert.throws(() => rows("a\n1", ["b"]));
  assert.match(
    csv([[" =2+2", "@name", "-1", "+456", "normal"]]),
    /^"' =2\+2","'@name","'-1","'\+456","normal"/,
  );
  assert.equal(domain("https://WWW.Example.COM/hi"), "example.com");
  for (const u of [
    "linkedin.com",
    "https://example.org@fake.example",
    "javascript:foo",
    "foo_bar.com",
    "foo..example.com",
    "-hold.example",
    "test-.example",
    "bad." + "a".repeat(64) + ".com",
    "localhost",
    "gmail.com",
    "example.com:222",
  ])
    assert.equal(domain(u), undefined);
  assert.equal(
    inputSchema.safeParse({ accounts: [{ source: "not valid" }] }).success,
    false,
  );
});
test("held relationship rows never return as unrestricted contacts", () => {
  const input =
    "name,company,role_signal,company_website,linkedin_profile,relationship_route,role_evidence_date,evidence_depth\nK Lee,Co,Founder,co.example,https://linkedin.com/in/klee,Existing client,2026-11-01,manual";
  const data = research(false, input);
  assert.equal(data.unresolved.length, 1);
  const active = research(
    false,
    input
      .replace("Existing client", "Direct candidate")
      .replace("https:", "HTTPS:"),
  );
  assert.equal(active.contacts[0].profile, "https://linkedin.com/in/klee");
  assert.equal(data.accounts[0].status, "hold");
  const noSlug = input.replace("/in/klee", "/in/");
  const bad = research(
    false,
    noSlug.replace("Existing client", "Direct candidate"),
  );
  assert.equal(bad.contacts.length, 0);
  assert.equal(bad.unresolved.length, 1);
  assert.equal(research(false, noSlug).accounts[0].status, "hold");
  assert.equal(
    research(false, noSlug).accounts[0].source,
    "https://co.example",
  );
  const plain = research(false, input.replace("https://", ""));
  assert.equal(plain.accounts[0].source, active.contacts[0].profile);
  assert.equal(data.contacts.length, 0);
});
test("snapshot identity, completeness, cache age and exclusions fail closed", async (t) => {
  const d = scratch(t);
  demo(d, today);
  rmSync(d.file("demo.json"));
  assert.equal((await sources(d, today, {}, env, now)).health.crmCurrent, true);
  assert.equal(
    (await sources(d, today, {}, env, new Date("2026-11-21T16:00:00Z"))).health
      .crmCurrent,
    false,
  );
  await assert.rejects(
    sources(d, today, {}, { ...env, GTM_TEAM_WORKSPACE: "other" }, now),
    /workspace/,
  );
  rmSync(d.file("exclusions.json"));
  assert.equal(
    (await sources(d, today, {}, env, now)).health.crmCurrent,
    false,
  );
  const team = JSON.parse(readFileSync(d.file("team.json"), "utf8"));
  team.snapshot.people = [];
  d.save("team.json", team);
  await assert.rejects(sources(d, today, {}, env, now), /Incomplete/);
});
test("no network script, injection, blocked address or match digest in generated HTML", async (t) => {
  const { b, dir, src } = await fixture(t);
  b.map.accounts[0].name = "</script><script>alert(1)</script>";
  const html = workbench(b);
  const source = offlineScript();
  assert.ok(html.includes("<script>" + source + "</script>"));
  assert.doesNotThrow(() => new Script(source));
  assert.doesNotMatch(html, /<script>alert|kai@orchard|<script src/i);
  assert.match(html, /default-src 'none'/);
  assert.ok(!html.includes(b.lists.matches[0].digests[0]));
  src.input.permissions = [];
  const closed = workbench(await brief(dir, src));
  assert.doesNotMatch(closed, /june@orchard\.example/);
});
