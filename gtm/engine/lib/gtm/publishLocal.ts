import { followUpQueue } from "./followUpQueue.ts";
import { accountDecisions } from "./accountDecisions.ts";
import { campaignResults } from "./campaignResults.ts";
import { campaignDetails } from "./campaignDetails.ts";
import { serviceResults } from "./serviceResults.ts";
import { offerCodes } from "./offers.ts";
import { exampleFile } from "./examples.ts";
import { csv } from "./normalize.ts";
import { serialized, type Store } from "./storage.ts";
import { createHash } from "node:crypto";
import type { Sources } from "./sources.ts";
import type { Brief } from "./brief.ts";
import { workbench } from "./workbench.ts";

export function publishLocal(dir: Store, src: Sources, b: Brief) {
  const reports = new Map<string, unknown>([
    [
      "creative.json",
      b.assets.map(({ reviewVersion, ...creative }) => {
        void reviewVersion;
        return creative;
      }),
    ],
    ["revenue.csv", serviceResults(b)],
    ["campaigns.csv", campaignDetails(b)],
    ["campaign-results.csv", campaignResults(b)],
    ["accounts.csv", accountDecisions(b)],
    ["attention.csv", followUpQueue(b)],
    [
      "unresolved.csv",
      csv([
        ["name", "reason", "source"],
        ...src.data.unresolved.map((a) => [a.name, a.reason, a.source]),
        ...b.map.missing.map((a) => [a, "Missing domain", "CRM"]),
      ]),
    ],
    ["brief.json", b],
    ["workbench.html", workbench(b)],
  ]);
  for (const code of offerCodes)
    reports.set("example-" + code + ".html", exampleFile(code));
  // Mark completion last. A partial filesystem failure must not leave an apparently valid review.
  dir.save("status.json", { complete: false });
  for (const [file, data] of [...src.staged, ...reports]) dir.save(file, data);
  dir.save("status.json", {
    complete: true,
    version: b.version,
    files: Object.fromEntries(
      [...reports].map(([k, v]) => [
        k,
        createHash("sha256").update(serialized(v)).digest("hex"),
      ]),
    ),
  });
}
