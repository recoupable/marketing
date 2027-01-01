import { sources } from "../sources.ts";
import { brief } from "../brief.ts";
import { operations, type Request } from "../operations.ts";
import { plan } from "../plan.ts";
import { deliver } from "../deliver.ts";
import type { Store } from "../storage.ts";
import type { command } from "./args.ts";
type Options = NonNullable<ReturnType<typeof command>>;
export async function processPlan(
  dir: Store,
  { o, asOf, flags }: Options,
  request: Request,
) {
  if (o.apply) {
    if (dir.has("demo.json")) throw Error("Demo cannot apply an action");
    // No network access until the local request and its preview agree.
    const cached = await sources(dir, asOf, {}, process.env);
    const p = plan(request, await brief(dir, cached), cached, operations(dir));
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
  const b = await brief(dir, src);
  if (o.apply) {
    const result = await deliver(dir, b, src, request, o.approve!, process.env);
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
}
