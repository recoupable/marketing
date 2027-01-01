import { hash } from "../normalize.ts";
import type { Action, Planning, Prepared } from "./context.ts";

export function planPlacement(
  req: Action<"meta-launch" | "meta-pause">,
  inputs: Planning,
): Prepared {
  const { b, log, now, context, requireCheck, accepted } = inputs;
  const root = "https://graph.facebook.com/" + req.version + "/";

  let content = "";
  const target = req.account + "/" + req.ad;
  const transitions = log.filter(
    (r) =>
      r.target === target &&
      ["meta-pause", "meta-launch"].includes(r.action) &&
      r.state !== "confirmed_no_effect",
  );
  requireCheck(
    transitions.every((r) => r.state === "accepted" && r.reference === req.ad),
    "Reconcile all prior status attempts on this ad",
  );
  const prior = transitions.at(-1);
  requireCheck(
    !prior || req.action === "meta-pause" || prior.action === "meta-pause",
    "An accepted launch requires a confirmed pause before relaunch",
  );
  // A distinct transition invalidates every earlier approval for this ad.
  const tag = prior ? hash([req.ad, prior.key]) : req.ad;
  if (prior) context.previousTransition = prior.key;
  const destination = root + req.ad;
  const payload = { status: req.action === "meta-pause" ? "PAUSED" : "ACTIVE" };
  if (req.action === "meta-launch") {
    const ad = log.find(
      (l) =>
        l.action === "meta-ad" &&
        l.state === "accepted" &&
        l.reference === req.ad &&
        l.context?.adset === req.adset &&
        l.context?.account === req.account,
    );
    const asset = b.assets.find((a) => a.reviewVersion === ad?.content);
    requireCheck(
      ad && asset && ["rights", "funds"].includes(asset.audience),
      "Launch only the reviewed, previously staged music ad",
    );
    if (asset) accepted(asset.id, asset.reviewVersion);
    const matched = b.lists.matches.find((x) => x.channel === "meta")!;
    accepted("match-meta", matched.version);
    const uploads = log.filter(
      (l) =>
        l.action === "meta-match" &&
        l.target === req.account + "/" + req.audience &&
        l.state !== "confirmed_no_effect",
    );
    const source = uploads[0];
    requireCheck(
      matched.count > 0 &&
        uploads.length === 1 &&
        source.state === "accepted" &&
        source.content === matched.version &&
        source.reference === req.audience &&
        source.context?.exclusive === "true",
      "One exclusive upload receipt required for the exact current audience",
    );
    requireCheck(
      Date.parse(req.endsAt) > now.valueOf() &&
        Date.parse(req.endsAt) - now.valueOf() <= 31 * 86400000,
      "Limit the approved lifetime to 31 days",
    );
    content = ad?.content || "";
    context.creative = ad?.context?.creative || "";
  }

  return { destination, target, tag, content, payload };
}
