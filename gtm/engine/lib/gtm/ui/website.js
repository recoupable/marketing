import { box, table, safe, num } from "./format.js";
function websiteResults(web) {
  return (
    (web
      ? box(
          "Website events",
          table(
            ["Event", "Count", "Visitors"],
            web.data.map((event) => [
              safe(event.eventName),
              num(event.count),
              num(event.visitors),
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
            web.forms.map((entry) => [
              safe(entry.path),
              safe(entry.eventName),
              num(entry.count),
              num(entry.visitors),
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
            web.failures.map((entry) => [
              safe(entry["eventData/reason"]),
              safe(entry.detail?.replaceAll("_", " ") || "No detail recorded"),
              num(entry.count),
              num(entry.visitors),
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
            web.channel.map((channel) => [
              safe(channel.eventName),
              safe(channel.utmCampaign || "No verified tag"),
              num(channel.count),
            ]),
          ),
          "A tag establishes a visit source. Signed services require a reviewed journey.",
        )
      : "")
  );
}

export { websiteResults };
