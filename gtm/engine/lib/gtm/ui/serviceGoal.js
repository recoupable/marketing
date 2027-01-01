import * as format from "./format.js";
export function serviceGoal(g) {
  return g
    ? format.box(
        "Services goal · " + g.by,
        format.table(
          [
            "Target MRR",
            "Target ARR",
            g.past ? "Rate on target date" : "Rate if open terms continue",
            g.past ? "Shortfall" : "New monthly fees needed",
          ],
          [
            [
              format.fee(g.mrr, g.currency),
              format.fee(g.arr, g.currency),
              format.fee(g.atGoal, g.currency),
              format.fee(g.gap, g.currency),
            ],
          ],
        ),
        "Applies only signed recurring starts and ends. Assumes open terms continue. Unverified wins or missing currency coverage leave the gap unknown.",
      )
    : "";
}
