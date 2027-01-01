import { offerCodes } from "./offers.ts";
import { exampleFile } from "./examples.ts";
import { csv, hash } from "./normalize.ts";
import type { Store } from "./storage.ts";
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
    [
      "revenue.csv",
      csv([
        [
          "as_of",
          "currency",
          "mrr_minor",
          "arr_minor",
          "last_month_end_minor",
          "net_change_minor",
          "month_project_fees_minor",
          "of_which_conditional_minor",
          "mrr_unknown_source_minor",
        ],
        ...b.signed.totals.map((r) => [
          b.asOf,
          r.currency,
          r.mrr,
          r.arr,
          r.last,
          r.netChange,
          r.projectFees,
          r.conditional,
          r.uncredited,
        ]),
      ]),
    ],
    [
      "campaigns.csv",
      csv([
        [
          "concept",
          "campaign",
          "audience",
          "funnel",
          "headline",
          "description",
          "call_to_action",
          "meta",
          "linkedin",
          "google",
          "organic",
          "status",
        ],
        ...b.assets.map((a) => [
          a.id,
          a.campaign,
          a.audience,
          a.funnel,
          a.headline,
          a.description,
          a.cta,
          a.urls.meta,
          a.urls.linkedin,
          a.urls.google,
          a.urls.organic,
          "draft",
        ]),
      ]),
    ],
    [
      "accounts.csv",
      csv([
        [
          "id",
          "domain",
          "company",
          "segment",
          "fit",
          "signal",
          "rank",
          "next",
          "held",
          "relationship",
          "owner_review",
          "source",
          "checked",
          "observation",
          "observed_at",
          "evidence",
        ],
        ...b.map.accounts.map((a) => [
          a.id,
          a.domain,
          a.name,
          a.segment,
          a.fit,
          a.heat,
          a.rank,
          a.action,
          a.hold || a.suppressed,
          a.crm.length > 0,
          a.needsOwner ? a.ownerVersion : "",
          a.source,
          a.checked,
          a.signal?.fact,
          a.signal?.at,
          a.signal?.source,
        ]),
      ]),
    ],
    [
      "attention.csv",
      csv([
        ["system", "name", "status", "task", "due", "next", "link"],
        ...b.book.flatMap((s) =>
          s.deals
            .filter((x) => x.open && x.attention !== "Scheduled")
            .map((x) => [
              s.workspace,
              x.name,
              x.stage,
              x.attention,
              x.due,
              x.next,
              x.link,
            ]),
        ),
        ...b.inbox.queue
          .filter((r) => r.actionable)
          .map((r) => [
            "Inbox",
            r.name,
            r.disposition,
            r.task ? "Linked task" : "Check owner",
            r.at,
            r.reason,
            r.link,
          ]),
        ...b.book.flatMap((s) =>
          s.agency
            .filter((x) => x.open && x.attention !== "Scheduled")
            .map((x) => [
              s.workspace,
              x.name,
              x.stage,
              x.attention,
              x.due,
              "Check previous conversation",
              x.link,
            ]),
        ),
        ...b.book.flatMap((s) =>
          s.weekly
            .filter((x) => x.attention !== "Planned")
            .map((x) => [
              s.workspace,
              x.name,
              x.stage,
              x.attention,
              x.due,
              x.next,
              x.link,
            ]),
        ),
      ]),
    ],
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
    files: Object.fromEntries([...reports].map(([k, v]) => [k, hash(v)])),
  });
}
