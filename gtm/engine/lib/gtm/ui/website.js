import { box, table, safe, num } from "./format.js";
function websiteResults(web) {
  return (
    (web
      ? box(
          "Website events",
          table(
            ["Event", "Count", "Visitors"],
            web.data.map((e) => [
              safe(e.eventName),
              num(e.count),
              num(e.visitors),
            ]),
          ),
          web.query.since.slice(0, 10) +
            " until " +
            web.query.until.slice(0, 10) +
            " exclusive, UTC. Visitors may trigger several events. These rows are independent.",
        )
      : "") +
    (web?.forms?.length
      ? box(
          "Intake by form",
          table(
            ["Form", "Event", "Attempts", "Visitors"],
            web.forms.map((f) => [
              safe(f.path),
              safe(f.eventName),
              num(f.count),
              num(f.visitors),
            ]),
          ),
          "An individual can try more than once or use multiple forms. Visitor counts overlap.",
        )
      : "") +
    (web?.failures?.length
      ? box(
          "Failed attempts",
          table(
            ["Reason", "Response group", "Attempts", "Visitors"],
            web.failures.map((f) => [
              safe(f["eventData/reason"]),
              safe(f.detail?.replaceAll("_", " ") || "No detail recorded"),
              num(f.count),
              num(f.visitors),
            ]),
          ),
          "Failure groups use coarse response types. The earlier rejected category alone cannot distinguish an invalid request from an unavailable service.",
        )
      : "") +
    (web?.channel?.length
      ? box(
          "Website campaign tags",
          table(
            ["Event", "Campaign", "Recorded events"],
            web.channel.map((r) => [
              safe(r.eventName),
              safe(r.utmCampaign || "No verified tag"),
              num(r.count),
            ]),
          ),
          "A tag establishes a visit source. Signed services require a reviewed journey.",
        )
      : "")
  );
}

export { websiteResults };
