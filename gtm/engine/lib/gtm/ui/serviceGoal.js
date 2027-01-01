import * as format from "./format.js";
export function serviceGoal(goal) {
  return goal
    ? format.box(
        "Services goal · " + goal.by,
        format.table(
          [
            "Target MRR",
            "Target ARR",
            goal.past ? "Rate on target date" : "Rate if open terms continue",
            goal.past ? "Shortfall" : "New monthly fees needed",
          ],
          [
            [
              format.fee(goal.mrr, goal.currency),
              format.fee(goal.arr, goal.currency),
              format.fee(goal.atGoal, goal.currency),
              format.fee(goal.gap, goal.currency),
            ],
          ],
        ),
        "Applies only signed recurring starts and ends. Assumes open terms continue. Unverified wins or missing currency coverage leave the gap unknown.",
      )
    : "";
}
