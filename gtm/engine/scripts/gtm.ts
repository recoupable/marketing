import { parseArgs } from "node:util";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { storage } from "../lib/gtm/storage.ts";
import { sources } from "../lib/gtm/sources.ts";
import { demo } from "../lib/gtm/demo.ts";
import { brief } from "../lib/gtm/brief.ts";
import { publishLocal } from "../lib/gtm/publishLocal.ts";
import { projectGraphed } from "../lib/gtm/projectGraphed.ts";
import { operations, requestSchema } from "../lib/gtm/operations.ts";
import { plan } from "../lib/gtm/plan.ts";
import { deliver } from "../lib/gtm/deliver.ts";
import { inspectMeta } from "../lib/gtm/inspectMeta.ts";
import { validate } from "../lib/gtm/normalize.ts";

const help = [
  "Recoup GTM · Node 24+ · private local state",
  "pnpm gtm <command> --dir runs/work",
  "  demo                 Create a fictional example in an empty folder and build it offline",
  "  init                 Create an input file for local, public research",
  "  build                Offline build from local files, optional --as-of YYYY-MM-DD",
  "  refresh              Live reads only. Select --attio --evidence --web --graphed --jobs --press --posts --insights --payments",
  "  project              Populate a new local TAM Map using a trusted GTM_TAM_APP path",
  "  review --file PATH   Import saved editorial decisions, without publishing",
  "  inspect --file NAME  Live read of Meta account and targeting for a local operation request",
  "  plan --file NAME     Offline preview of a local operation request",
  "  plan --file NAME --apply --approve DIGEST   Recheck the approved action and perform it once",
  "No scheduled execution. Review the exact operation in preview.json and obtain specific authorization first.",
].join("\n");

async function main() {
  process.umask(0o077);
  const str = { type: "string" } as const,
    flag = { type: "boolean" } as const;
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    strict: true,
    options: {
      help: { ...flag, short: "h" },
      dir: str,
      "as-of": str,
      file: str,
      approve: str,
      apply: flag,
      attio: flag,
      evidence: flag,
      web: flag,
      graphed: flag,
      jobs: flag,
      press: flag,
      posts: flag,
      insights: flag,
      payments: flag,
    },
  });
  const cmd = positionals[0];
  if (o.help || !cmd || cmd === "help") {
    console.log(help);
    return;
  }
  if (
    positionals.length !== 1 ||
    ![
      "demo",
      "init",
      "build",
      "refresh",
      "project",
      "review",
      "plan",
      "inspect",
    ].includes(cmd)
  )
    throw Error("Unknown command. Run pnpm gtm --help.");
  const flags = {
    attio: o.attio,
    evidence: o.evidence,
    web: o.web,
    graphed: o.graphed,
    jobs: o.jobs,
    press: o.press,
    posts: o.posts,
    insights: o.insights,
    payments: o.payments,
  };
  if ((cmd === "refresh") !== Object.values(flags).some(Boolean))
    throw Error("Use refresh and one or more read flags together.");
  if (o["as-of"] && !["build", "demo"].includes(cmd))
    throw Error("The date override is for offline builds only.");
  if (!!o.file !== ["review", "plan", "inspect"].includes(cmd))
    throw Error("Specify --file only with review, plan or inspect.");
  if (
    (o.apply || o.approve) &&
    (cmd !== "plan" || !o.apply || !o.approve?.match(/^[a-f0-9]{64}$/))
  )
    throw Error("Use both --apply and --approve with a reviewed plan.");
  const asOf = validate(
    z.iso.date(),
    o["as-of"] ?? new Date().toISOString().slice(0, 10),
    "As-of date",
  );
  const dir = storage(o.dir ?? (cmd === "demo" ? "runs/demo" : "runs/work"));
  await dir.lock(async () => {
    if (cmd === "init") {
      if (dir.has("input.json"))
        throw Error("Workspace is already initialized");
      dir.save("input.json", {
        includeResearch: true,
        priority: "music",
        accounts: [],
        contacts: [],
        signals: [],
        events: [],
        performance: [],
      });
      console.log("Created private input.json");
      return;
    }
    if (cmd === "demo") demo(dir, asOf);
    if (!dir.has("input.json"))
      throw Error(
        "Initialize the private directory or supply input.json first.",
      );
    const request =
      cmd === "plan" || cmd === "inspect"
        ? validate(requestSchema, dir.get(o.file!), "Request")
        : undefined;
    if (cmd === "inspect") {
      if (
        dir.has("demo.json") ||
        !request ||
        !("version" in request) ||
        !("account" in request)
      )
        throw Error("Use a Meta request in a non-demo directory");
      dir.save(
        "inspection.json",
        await inspectMeta(request, process.env.GTM_META_READ_TOKEN || ""),
      );
      console.log("Verified Meta snapshot in inspection.json");
      return;
    }
    let batch;
    if (cmd === "review") {
      try {
        batch = JSON.parse(readFileSync(o.file!, "utf8"));
      } catch {
        throw Error("Cannot read review file");
      }
    }
    if (o.apply) {
      if (dir.has("demo.json")) throw Error("Demo cannot apply an action");
      // No network access until the local request and its preview agree.
      const cached = await sources(dir, asOf, {}, process.env);
      const p = plan(
        request,
        await brief(dir, cached),
        cached,
        operations(dir),
      );
      if (
        !dir.has("preview.json") ||
        JSON.stringify(dir.get("preview.json")) !== JSON.stringify(p) ||
        p.version !== o.approve ||
        p.blockers.length
      )
        throw Error("No current eligible preview with this approval");
      if (request?.action !== "meta-pause") flags.attio = true;
    }
    const src = await sources(dir, asOf, flags, process.env);
    const b = await brief(dir, src, batch);
    if (cmd === "project") {
      const receipt = await projectGraphed(
        dir,
        b,
        process.env.GTM_TAM_APP ?? "",
      );
      console.log(
        JSON.stringify({
          accounts: receipt.accounts,
          signals: receipt.signals,
          credits: receipt.credits,
          hosted: false,
        }),
      );
      return;
    }
    if (cmd === "plan") {
      if (o.apply) {
        const result = await deliver(
          dir,
          b,
          src,
          request,
          o.approve!,
          process.env,
        );
        console.log(JSON.stringify(result));
        return;
      }
      const p = plan(request, b, src, operations(dir));
      dir.save("preview.json", p);
      console.log(
        JSON.stringify({
          action: p.request.action,
          version: p.version,
          blockers: p.blockers,
          apply: false,
        }),
      );
      return;
    }
    publishLocal(dir, src, b);
    console.log(
      JSON.stringify({
        asOf: b.asOf,
        demo: b.health.demo,
        crmCurrent: b.health.crmCurrent,
        counts: b.counts,
        media: b.media.length,
        reviewed: b.reviews.length,
        workbench: "workbench.html",
        externalWrites: 0,
      }),
    );
  });
}
main().catch((e) => {
  // Never print provider response bodies, credentials, Zod input, private paths or stack traces.
  const message =
    e instanceof Error &&
    e.constructor === Error &&
    /^[\w ,.:()_/-]{1,260}$/.test(e.message) &&
    !e.message.includes("/")
      ? e.message
      : "Check private inputs, network availability and provider configuration.";
  console.error("GTM stopped. " + message);
  process.exitCode = 1;
});
