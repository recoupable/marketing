import { test } from "node:test";
import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  readdirSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { assemble } from "../assemble.mjs";
import { verifyRelease } from "../service/serve.mjs";
import { rank } from "../service/rank.mjs";
function layout(t) {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "private-stage-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const resources = join(dir, "resources"),
    output = join(dir, "output");
  mkdirSync(join(resources, "graphed-tam/lib"), {
    recursive: true,
    mode: 0o700,
  });
  writeFileSync(
    join(resources, "graphed-tam/lib/score.mjs"),
    'export const quadrant=()=> "quiet";',
  );
  writeFileSync(join(resources, "measures.mjs"), "export default 1;");
  return { resources, output };
}
test("a linked resource directory is rejected before packaging", (t) => {
  const dirs = layout(t);
  const alias = dirs.resources + "-linked";
  symlinkSync(dirs.resources, alias);
  assert.throws(() => assemble({ ...dirs, resources: alias }));
});
test("server assembly is deterministic, ignores raw exports and refuses altered modules", (t) => {
  const dirs = layout(t);
  for (const file of [
    ".env",
    "team.json",
    "sales.json",
    "events.csv",
    "private.md",
    "input.json",
    "api-key.txt",
    "dashboard.html",
  ]) {
    writeFileSync(join(dirs.resources, file), "private-marker-never-include");
  }
  const first = assemble(dirs),
    second = assemble(dirs);
  const url = pathToFileURL(first + "/");
  assert.notEqual(first, second);
  assert.deepEqual(
    readFileSync(join(first, "release.json")),
    readFileSync(join(second, "release.json")),
  );
  const inventory = JSON.parse(
    readFileSync(join(first, "release.json")),
  ).integrity;
  assert(
    !Object.keys(inventory).some((name) =>
      /\.env|tests|token|secrets|\.node$|\.html$|\.command$|\/scripts\/gtm\.ts/.test(
        name,
      ),
    ),
  );
  for (const name in inventory)
    assert(
      !readFileSync(join(first, name)).includes("private-marker-never-include"),
    );
  verifyRelease(url);
  const manifest = JSON.parse(readFileSync(join(first, "package.json")));
  const lock = JSON.parse(readFileSync(join(first, "package-lock.json")));
  assert.deepEqual(lock.packages[""].dependencies, manifest.dependencies);
  assert(
    Object.keys(lock.packages).length >
      Object.keys(manifest.dependencies).length,
  );
  writeFileSync(join(first, "service/compute.mjs"), "invalid");
  assert.throws(() => verifyRelease(url));
  verifyRelease(pathToFileURL(second + "/"));
});
test("packaging does not follow a symlink into private data or leave a partial service", (t) => {
  const dirs = layout(t);
  rmSync(join(dirs.resources, "measures.mjs"));
  symlinkSync(
    "graphed-tam/lib/score.mjs",
    join(dirs.resources, "measures.mjs"),
  );
  assert.throws(() => assemble(dirs));
  assert.deepEqual(readdirSync(dirs.output), []);
});
test("only permitted company-level signals reach the database-free map", () => {
  const a = {
    music: true,
    domain: "catalog.example.org",
    name: "Example recordings",
    fit: 60,
    tier: "B",
    id: "music",
    buyers: [{ name: "Sample Buyer" }],
    segment: "rightsholders",
    evidence: [
      {
        kind: "hiring",
        source: "https://www.example.org/jobs",
        points: 20,
        at: "2027-01-01",
        fact: "New licensing team",
      },
      {
        kind: "inquiry",
        source: "https://www.example.org/private",
        points: 50,
        at: "2027-01-01",
        fact: "Requested a review",
      },
      {
        kind: "news",
        source: "https://www.example.org/person",
        points: 15,
        at: "2027-01-01",
        fact: "Sample Buyer spoke",
      },
      {
        kind: "news",
        source: "https://www.example.org/copy",
        points: 15,
        at: "2027-01-01",
        fact: "hello@sample.example",
      },
    ],
  };
  for (const fact of [
    "新聞@例え.テスト",
    "hello＠ｅｘａｍｐｌｅ．ｏｒｇ",
    "example%40example.com",
  ]) {
    a.evidence.push({ ...a.evidence[0], fact });
  }
  a.evidence.push({
    ...a.evidence[0],
    source: "https://www.example.org/buyer%40example.org",
  });
  const report = {
    asOf: "2027-01-01",
    map: {
      accounts: [
        a,
        { ...a, hold: true },
        { ...a, suppressed: true },
        { ...a, music: false },
      ],
    },
  };
  const model = {
    priorityOf: (fit, heat) => Math.round(0.55 * fit + 0.45 * heat),
    quadrant: () => "quiet",
  };
  const result = rank(report, model);
  assert.equal(result.accounts, 1);
  assert.equal(result.signals, 1);
  assert(
    !/Sample Buyer|hello@sample.example|Requested a review/.test(result.html),
  );
  assert(result.html.includes("New licensing team"));
  assert.throws(() =>
    rank(
      { ...report, map: { accounts: [{ ...a, name: "買手@例え.テスト" }] } },
      model,
    ),
  );
  assert.throws(() => rank(report, { ...model, priorityOf: () => -1 }));
});
