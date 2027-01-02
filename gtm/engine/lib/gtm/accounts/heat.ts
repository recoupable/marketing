import type { Input, Signal } from "../schema.ts";
import { day, key } from "../normalize.ts";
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
export function scoreEvidence(signals: Signal[], asOf: string, input: Input) {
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
  return { evidence, heat };
}
