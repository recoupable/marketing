import test from "node:test";
import assert from "node:assert/strict";
import { fixture, today } from "./gtmFixture.ts";
import { websitePath } from "../lib/gtm/crm/websitePath.ts";
import { touch } from "../lib/gtm/crm/touch.ts";
import { domain, rows } from "../lib/gtm/normalize.ts";
import { journeys } from "../lib/gtm/journeys.ts";
import { brief } from "../lib/gtm/brief.ts";
import { followUpQueue } from "../lib/gtm/followUpQueue.ts";
import { performanceSchema } from "../lib/gtm/schema.ts";
import { headlineItem } from "../lib/gtm/news/headline.ts";

test("labeled website paths and bounded tags keep exact source evidence only", () => {
  assert.equal(
    websitePath("Website path: Project brief /start-project\r\n\r\nBrief"),
    "/start-project",
  );
  assert.equal(websitePath("Website path: /contact"), "/contact");
  assert.equal(
    websitePath(
      "Message: Website path: Project brief /start-project\n\nA question",
    ),
    "/start-project",
  );
  assert.equal(
    websitePath(
      "Message: Website path: AI transformation\n\nBrief\n\nSubmission ID: 123\nSource: /contact\n",
    ),
    "/contact",
  );
  assert.equal(
    websitePath(
      "Message: Website path: /start-project\n\nSource: /contact\nMore text\nSource: /operations/contact",
    ),
    "/operations/contact",
  );
  assert.equal(
    websitePath("Message: Website path: /contact\nSource: /private"),
    undefined,
  );
  assert.equal(websitePath("Website path: /unrecognized"), undefined);
  assert.equal(
    websitePath("Website path: /contact\nWebsite path: /start-project"),
    undefined,
  );
  const tags =
    "source=linkedin; medium=organic; campaign=music; content=carousel-row-14";
  assert.equal(touch(tags + "; term=other…")?.creative, "carousel-row-14");
  assert.equal(touch(tags + "…"), undefined);
  assert.equal(touch(tags + "; content=duplicate"), undefined);
  assert.equal(domain("https://пример.рф"), "xn--e1afmkfd.xn--p1ai");
});
test("a website and CRM form conflict stops reviewed journey credit until reconciled", async (t) => {
  const { dir, src } = await fixture(t);
  const n = src.snapshots[0].website[0];
  n.path = "/contact";
  n.submission = "4".repeat(64);
  src.reviews = [
    {
      note: n.id,
      market: "funds",
      checked: today,
      reason: "Confirmed request",
      disposition: "services",
    },
  ];
  src.web = {
    query: { since: "2026-11-01T00:00:00Z", until: today + "T00:00:00Z" },
    data: [{ eventName: "inquiry_submitted", visitors: 1, count: 1 }],
    receipts: [{ id: n.submission, count: 1, path: "/start-project" }],
  };
  const links = [
    {
      note: n.id,
      journey: "request",
      evidence: "Reviewed note",
      reviewedOn: today,
      funnel: "F12",
    },
  ];
  const project = async () =>
    journeys(links, src.snapshots, (await brief(dir, src)).inbox, today);
  await assert.rejects(project(), /ambiguous/);
  n.path = "/start-project";
  assert.equal((await project()).length, 1);
});
test("invalid news dates and impossible reach cannot increase priority", async (t) => {
  const { src } = await fixture(t);
  const result = headlineItem(
    {
      id: 1,
      date_gmt: "2026-11-00T12:00:00",
      link: "https://www.wmg.com/press/example",
      title: { rendered: "Test Label signs deal" },
    },
    "www.wmg.com",
    new Map(),
    today,
    "2026-11-01",
  );
  assert.equal(result, undefined);
  const p = src.input.performance[0];
  assert.equal(
    performanceSchema.safeParse({ ...p, reach: p.impressions + 1 }).success,
    false,
  );
});
test("a completed task never hides a follow-up, and scheduling a direct task preserves open related work", async (t) => {
  const { dir, src } = await fixture(t);
  const db = src.snapshots[1];
  const deal = db.deals[0];
  db.tasks.push({
    id: "closed",
    linked: [deal.id],
    done: true,
    due: "2026-11-01",
  });
  let b = await brief(dir, src);
  assert.equal(b.book[1].deals[0].attention, "No linked task");
  assert.equal(b.book[1].deals[0].companyName, "Moor Fund");
  db.tasks.push(
    { id: "next", linked: [deal.id], done: false, due: "2026-11-24" },
    { id: "old", linked: [deal.company!], done: false, due: "2026-11-06" },
  );
  b = await brief(dir, src);
  const first = b.book[1].deals[0];
  const urgent = {
    ...first,
    id: "urgent",
    name: "Requested fees",
    rank: first.rank + 3,
    attention: "No linked task",
    related: [],
  };
  b.book[1].deals.push(urgent);
  const tasks = rows(followUpQueue(b), [
    "task",
    "due",
    "related_task_due",
    "name",
  ]);
  assert.equal(tasks[0].name, "Requested fees");
  assert.equal(tasks[1].task, "Check related task first");
  assert.equal(tasks[1].due, "2026-11-24");
  assert.equal(tasks[1].related_task_due, "2026-11-06");
});
