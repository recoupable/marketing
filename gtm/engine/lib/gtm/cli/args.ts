import { parseArgs } from "node:util";
import { z } from "zod";
import { validate } from "../normalize.ts";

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

export function command() {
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
  return { cmd, o, flags, asOf };
}
