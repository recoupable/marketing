import { storage } from "../lib/gtm/storage.ts";
import { sources } from "../lib/gtm/sources.ts";
import { brief } from "../lib/gtm/brief.ts";
import { publishLocal } from "../lib/gtm/publishLocal.ts";
import { projectGraphed } from "../lib/gtm/projectGraphed.ts";
import { command } from "../lib/gtm/cli/args.ts";
import { init, setup, inspect } from "../lib/gtm/cli/setup.ts";
import { processPlan } from "../lib/gtm/cli/plan.ts";
async function main() {
  process.umask(0o077);
  const options = command();
  if (!options) return;
  const { cmd, o, flags, asOf } = options;
  const dir = storage(o.dir ?? (cmd === "demo" ? "runs/demo" : "runs/work"));
  await dir.lock(async () => {
    if (cmd === "init") return init(dir);
    const { request, batch } = setup(dir, options);
    if (cmd === "inspect") return inspect(dir, request);
    if (cmd === "plan") {
      if (!request) throw Error("Specify one request");
      return processPlan(dir, options, request);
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
