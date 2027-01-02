import type { Account, Input, Signal } from "./schema.ts";
import { fresh } from "./normalize.ts";
import { scoreEvidence } from "./accounts/heat.ts";
const base = {
  funds: 60,
  rightsholders: 60,
  executives: 55,
  operators: 25,
  institutional: 25,
  partners: 25,
  research: 10,
};

export function score(
  a: Account,
  signals: Signal[],
  asOf: string,
  input: Input,
  hasBuyer: boolean,
) {
  const music = ["funds", "rightsholders"].includes(a.segment);
  const reasons: { points: number; reason: string }[] = [
    { points: base[a.segment], reason: a.segment },
  ];
  if (a.priority) reasons.push({ points: 10, reason: "Research priority" });
  if (a.capacity === "lean")
    reasons.push({ points: 10, reason: "Lean implementation team" });
  if (a.capacity === "substantial")
    reasons.push({
      points: -15,
      reason: "Check overlap with internal engineering",
    });
  if (hasBuyer)
    reasons.push({ points: 10, reason: "Recently verified buyer role" });
  if (a.status === "verified" && fresh(asOf, a.checked, 30))
    reasons.push({ points: 5, reason: "Current company evidence" });
  if (music) reasons.push({ points: 5, reason: "Selected market" });
  const fit = Math.max(
    0,
    Math.min(
      100,
      reasons.reduce((n, x) => n + x.points, 0),
    ),
  );
  const { evidence, heat } = scoreEvidence(signals, asOf, input);
  return {
    fit,
    reasons,
    tier: fit >= 75 ? "A" : fit >= 55 ? "B" : fit >= 35 ? "C" : "D",
    heat,
    evidence,
    rank: Math.round(0.55 * fit + 0.45 * heat),
    music,
  };
}
