import test from "node:test";
import assert from "node:assert/strict";
import { fixture, now, reason, today, uuid } from "./gtmFixture.ts";
import { touch } from "../lib/gtm/crm/touch.ts";
import { plan } from "../lib/gtm/plan.ts";
import { brief } from "../lib/gtm/brief.ts";
import { detail, importAccount } from "../lib/gtm/tam/remote.ts";

test("Graphed timestamps use the UTC scoring date and calendar dates stay unchanged", () => {
  const dates = [
    "2026-11-18T23:30:00-05:00",
    "2026-11-18T01:30:00+03:00",
    "2026-11-18",
    "2026-11-18T17:00:00Z",
  ];
  const company = detail.parse({
    id: 1,
    domain: "label.example",
    contacts: [],
    signals: dates.map((occurred_at) => ({
      occurred_at,
      url: "https://label.example/press",
      point: "Team expansion",
      type: "headcount",
    })),
  });
  const result = importAccount(
    company,
    company.domain,
    "https://public.example/label",
    today,
  );
  assert.deepEqual(
    result.signals.map((s) => s.at),
    ["2026-11-19", "2026-11-17", "2026-11-18", "2026-11-18"],
  );
  assert.equal(result.unusable, 0);
});

test("malformed marketing keys cannot be joined to a signed deal", () => {
  const tags = (campaign: string, creative: string) =>
    touch(
      "medium=paid; source=linkedin; campaign=" +
        campaign +
        "; content=" +
        creative,
    );
  assert.equal(tags("music-1", "report.2")?.channel, "linkedin");
  for (const bad of ["two words", "/private", "_bad", "a".repeat(161)]) {
    assert.equal(tags(bad, "card"), undefined);
    assert.equal(tags("music", bad), undefined);
  }
});
test("an archived completed task permits a new plan while an open task still blocks one", async (t) => {
  const { dir, src } = await fixture(t);
  const sales = src.snapshots.find((s) => s.kind === "sales")!;
  const task = { id: "historic", linked: ["deal"], done: true };
  sales.tasks.push(task);
  const request = {
    ...reason,
    action: "task",
    workspace: "sales",
    object: "deals",
    record: "deal",
    owner: uuid,
    content: "Review the project scope",
    deadline: "2026-11-22T16:00:00Z",
  };
  const blockers = async () =>
    plan(request, await brief(dir, src), src, [], now).blockers;
  assert.deepEqual(await blockers(), []);
  task.done = false;
  assert.match((await blockers()).join(" "), /existing open task/);
});
