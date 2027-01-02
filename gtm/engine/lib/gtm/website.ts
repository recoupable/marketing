import { z } from "zod";
import { validate } from "./normalize.ts";
import { inquiries } from "./inquiries.ts";
import * as reader from "./analyticsReader.ts";
import * as fields from "./analyticsDimensions.ts";
export async function website(
  project: string,
  team: string,
  asOf: string,
  query?: reader.Client,
) {
  const { names, filter } = reader;
  const { read, since, until } = reader.analyticsReader(
    project,
    team,
    asOf,
    query,
  );
  const data = validate(
    z.array(fields.metric),
    await read(["eventName"]),
    "Analytics totals",
  );
  const byDay = validate(
    z.array(fields.daily),
    await read(["day", "eventName"], filter(names)),
    "Daily analytics",
  );
  const totals = (event: string) =>
    data.find((x) => x.eventName === event)?.count ?? 0;
  if (
    byDay.some((row) => !names.includes(row.eventName)) ||
    names.some(
      (name) =>
        totals(name) !==
        byDay
          .filter((row) => row.eventName === name)
          .reduce((n, row) => n + row.count, 0),
    )
  )
    throw Error("Daily and total inquiry counts differ");

  const { rows, receipts, failures, forms } = fields.analyticsDimensions(
    await read(
      ["eventData/submission_id", "requestPath"],
      filter(["inquiry_submitted"]),
    ),
    await read(
      ["eventData/reason", "eventData/failure_kind"],
      filter(["inquiry_failed"]),
    ),
    await read(["eventData/source", "eventName"], filter(names)),
  );
  if (rows.reduce((n, row) => n + row.count, 0) !== totals("inquiry_submitted"))
    throw Error("Submission total changed during refresh");

  if (
    forms.some((row) => !names.includes(row.eventName)) ||
    names.some(
      (name) =>
        totals(name) !==
        forms
          .filter((row) => row.eventName === name)
          .reduce((n, row) => n + row.count, 0),
    )
  )
    throw Error("Form sources do not reconcile");
  if (
    failures.reduce((n, row) => n + row.count, 0) !== totals("inquiry_failed")
  )
    throw Error("Failure reasons do not reconcile");
  const channel = validate(
    z.array(fields.campaign),
    await read(
      ["utmCampaign", "eventName"],
      filter(["inquiry_submitted", "inquiry_started", "subscribe_submitted"]),
    ),
    "Campaign evidence",
  ).map((c) => ({
    ...c,
    utmCampaign:
      c.utmCampaign && /^[a-z0-9_.:-]{1,160}$/i.test(c.utmCampaign)
        ? c.utmCampaign
        : "",
  }));
  const result = {
    query: { project, team, since, until, groupBy: ["eventName"], limit: 100 },
    data,
    byDay,
    receipts,
    failures,
    forms,
    channel,
  };
  inquiries(undefined, [], result);
  return result;
}
