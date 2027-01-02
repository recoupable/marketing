import type { Brief } from "./brief.ts";
import { csv } from "./normalize.ts";
export function serviceResults(b: Brief) {
  return csv([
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
      "active_fixed_scope_minor",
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
      r.activeProjects,
    ]),
  ]);
}
