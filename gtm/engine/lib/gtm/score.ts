import type { Account, Input, Signal } from "./schema.ts";
import { day, fresh, key } from "./normalize.ts";

const points: Record<Signal["kind"], number> = {
  inquiry: 50,
  reply: 35,
  mandate: 30,
  acquisition: 25,
  funding: 17,
  hiring: 19,
  growth: 9,
  technology: 8,
  executive: 15,
  news: 7,
  engagement: 4,
  visitor: 2,
};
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
  const seen = new Set<string>(),
    kinds = new Set<string>();
  const evidence = [...signals]
    .sort(
      (x, y) => y.at.localeCompare(x.at) || x.source.localeCompare(y.source),
    )
    .map((s) => {
      const url = new URL(s.source);
      url.hash = "";
      url.search = "";
      const ids = [
        "url:" + url.href.replace(/\/$/, ""),
        "fact:" + key(s.fact),
        ...(s.eventId ? ["event:" + s.eventId] : []),
      ];
      const reason = !s.verified
        ? "Unverified"
        : day(asOf, s.at) < 0
          ? "Future"
          : day(asOf, s.at) > 120
            ? "Expired"
            : ids.some((t) => seen.has(t))
              ? "Duplicate"
              : kinds.has(s.kind)
                ? "Earlier evidence of same type"
                : "Counted";
      if (reason === "Counted") {
        ids.forEach((i) => seen.add(i));
        kinds.add(s.kind);
      }
      return {
        ...s,
        reason,
        points:
          reason === "Counted"
            ? Math.round(
                (input.weights[s.kind] ?? points[s.kind]) *
                  Math.pow(0.5, day(asOf, s.at) / 30),
              )
            : 0,
      };
    });
  const heat = Math.min(
    100,
    evidence.reduce((n, x) => n + x.points, 0),
  );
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
