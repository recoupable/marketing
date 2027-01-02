import test from "node:test";
import assert from "node:assert/strict";
import { Script } from "node:vm";
import { fileURLToPath } from "node:url";
import { buildSync } from "esbuild";

// Exercise the browser code with the same bundler as the offline desk.
function renderer() {
  const bundle = buildSync({
    entryPoints: [
      fileURLToPath(new URL("../lib/gtm/ui/website.js", import.meta.url)),
    ],
    globalName: "view",
    format: "iife",
    bundle: true,
    write: false,
    platform: "browser",
  });
  const textContent = JSON.stringify({ map: { accounts: [] }, book: [] });
  const script = new Script(
    bundle.outputFiles[0].text + "\nview.websiteResults",
  );
  return script.runInNewContext({
    document: { getElementById: () => ({ textContent }) },
  }) as (web?: unknown) => string;
}

const events = {
  query: { since: "2026-11-01T00:00:00Z", until: "2026-12-01T00:00:00Z" },
  data: [{ eventName: "contact_failed", count: 4, visitors: 2 }],
};

test("absent website data is distinct from a measured window without optional breakdowns", () => {
  const render = renderer();
  assert.equal(render(), "");
  const basic = render(events);
  assert.match(basic, /Website events/);
  assert.match(basic, /2026-11-01 until 2026-12-01 exclusive, UTC/);
  assert.match(basic, /contact_failed<\/td><td>4<\/td><td>2/);
  assert.doesNotMatch(
    basic,
    /Intake by form|Failed attempts|Website campaign tags/,
  );
  assert.equal(
    render({ ...events, forms: [], failures: [], channel: [] }),
    basic,
  );
  assert.match(render({ ...events, data: [] }), /No records in this view/);
});

test("intake shows missing failure detail honestly and escapes provider text", () => {
  const render = renderer();
  const attempt = { "eventData/reason": "rejected", count: 2, visitors: 1 };
  const failures = [attempt, { ...attempt, detail: "service_unavailable" }];
  const partial = render({ ...events, failures });
  assert.match(partial, /Failed attempts/);
  assert.match(partial, /rejected<\/td><td>No detail recorded/);
  assert.match(partial, /service unavailable/);
  assert.doesNotMatch(partial, /Intake by form|Website campaign tags/);
  const full = render({
    ...events,
    failures,
    forms: [{ ...events.data[0], path: "/contact<script>" }],
    channel: [events.data[0], { ...events.data[0], utmCampaign: "<test>" }],
  });
  assert.match(full, /Intake by form/);
  assert.match(full, /Website campaign tags/);
  assert.match(full, /No verified tag/);
  assert.doesNotMatch(full, /<script>|<test>/);
  assert.match(full, /&lt;test&gt;/);
});
