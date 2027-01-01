import { z } from "zod";
import { inconsistentPath } from "./crm/websitePath.ts";
import type { Crm } from "./attio.ts";
import { validate, hash } from "./normalize.ts";
import { review, websiteSchema } from "./inquirySchema.ts";
import { reconcileWebsite } from "./reconcileWebsite.ts";
export { websiteSchema } from "./inquirySchema.ts";
export function inquiries(team: Crm | undefined, raw: unknown, web?: unknown) {
  const reviews = validate(z.array(review), raw, "Inquiry reviews");
  if (new Set(reviews.map((r) => r.note)).size !== reviews.length)
    throw Error("Duplicate inquiry review");
  const metrics = web
    ? validate(websiteSchema, web, "Web analytics")
    : undefined;

  const receipts = team?.website.filter((x) => x.type === "inquiry") || [];
  const people = new Map(team?.people.map((x) => [x.id, x]));
  const entries = team?.lists.agency_leads || [];
  const analytics = reconcileWebsite(metrics, receipts, entries);
  const queue = receipts
    .map((n) => {
      const p = people.get(n.person),
        r = reviews.find((v) => v.note === n.id);
      const internal =
        p?.emails.some((s) =>
          /@recoupable\.(dev|com)$|@example\.|\.invalid$|[+._-]test\b/i.test(s),
        ) ||
        /\b(test|testing|smoke|codex|probe|fake|synthetic|verification|QA|fixture)\b/i.test(
          p?.name || "",
        );
      const reason = internal
        ? "Internal or test identifier"
        : r?.reason || "Verify the original inquiry, sender and history.";
      const disposition = internal ? "test" : r?.disposition || "unreviewed";
      const assigned =
        disposition === "services"
          ? "Sidney"
          : ["build", "setup"].includes(disposition)
            ? "Sweetman"
            : "Triage";
      const onList = entries.some((e) => e.record === n.person);
      const eligible =
        !onList &&
        !!p &&
        !internal &&
        !p.unsubscribed &&
        ["check_scope", "services", "build", "setup", "unreviewed"].includes(
          disposition,
        );
      const matches = metrics?.receipts.find((x) => x.id === n.submission);
      const conflict = inconsistentPath(n.path, matches?.path);
      const seen = matches?.count === 1 && !conflict;
      const repeat =
        !!n.submission &&
        receipts.some((w) => w.id !== n.id && w.submission === n.submission);
      const needsReview = eligible && !repeat;
      const actionable = needsReview && (!metrics || seen);
      return {
        id: n.id,
        person: n.person,
        path: n.path,
        conflict,
        at: n.at.slice(0, 10),
        disposition,
        market: r?.market,
        assigned,
        reason,
        onList,
        seen: seen && !repeat,
        repeat,
        name: eligible ? p?.name : undefined,
        reply: actionable ? r?.reply : undefined,
        needsReview,
        actionable,
        checked: r?.checked,
        tagged: !!(n.first || n.campaign),
        trackedId: n.submission ? hash(n.submission).slice(0, 12) : undefined,
        task: team!.tasks.some((t) => !t.done && t.linked.includes(n.person)),
        link: `https://app.attio.com/${team!.workspace}/person/${n.person}/overview`,
      };
    })
    .sort(
      (a, b) =>
        Number(b.actionable) - Number(a.actionable) ||
        Number(b.needsReview) - Number(a.needsReview) ||
        b.at.localeCompare(a.at),
    );

  return {
    queue,
    ...analytics,
    people: new Set(queue.map((x) => x.person)).size,
    unmatchedReviews: reviews.filter((r) => !queue.some((x) => x.id === r.note))
      .length,
  };
}
