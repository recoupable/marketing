import type { Brief } from "./brief.ts";
import { csv } from "./normalize.ts";
export function campaignDetails(b: Brief) {
  return csv([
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
      "creative_version",
      "review_version",
      "script_json",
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
      a.version,
      a.reviewVersion,
      JSON.stringify(a.script),
    ]),
  ]);
}
