import { hash } from "./normalize.ts";
import { catalog } from "./studio/catalog.ts";
import { reporting } from "./studio/reporting.ts";
// Each variation changes the decision and the evidence shown. No invented testimonial, customer value or ROI.
const concepts = [...catalog, ...reporting] as const;
export function creative(site: string, asOf: string) {
  const campaign = "music-rights-" + asOf.slice(0, 7);
  return concepts.map(
    ([id, headline, hook, lesson, cta, path, audience, frame, ...steps]) => {
      const funnel = path === "/roi" ? "F10" : "F12";
      const urls = Object.fromEntries(
        ["meta", "linkedin", "google", "organic"].map((channel) => {
          const u = new URL(path, site);
          u.search = new URLSearchParams({
            utm_source: channel === "organic" ? "linkedin" : channel,
            utm_medium: channel === "organic" ? "organic" : "paid",
            utm_campaign: campaign,
            utm_content: id,
          }).toString();
          return [channel, u.href];
        }),
      );
      const asset = {
        id,
        headline,
        hook,
        lesson,
        cta,
        audience,
        frame,
        steps,
        path,
        urls,
        campaign,
        funnel,
        script: [
          { at: 0, line: headline },
          { at: 3, line: hook },
          { at: 7, line: lesson },
          { at: 12, line: cta },
        ],
        description: hook + " " + lesson,
        post: [
          hook,
          "",
          lesson,
          "",
          ...steps.map((line, i) => String(i + 1) + ". " + line),
          "",
          cta + " " + urls.organic,
        ].join("\n"),
      };
      return { ...asset, version: hash(asset) };
    },
  );
}
export type Creative = ReturnType<typeof creative>[number];
