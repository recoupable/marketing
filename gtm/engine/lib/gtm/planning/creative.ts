import type { Action, Planning, Prepared } from "./context.ts";
import { hash } from "../normalize.ts";
export function planCreative(
  req: Action<"meta-video" | "meta-poster" | "meta-creative" | "meta-ad">,
  inputs: Planning,
): Prepared {
  const { b, log, context, requireCheck, accepted, prior } = inputs;
  const root = "https://graph.facebook.com/" + req.version + "/";

  let destination = "";
  let tag = "";
  let file = "";
  let payload: Record<string, unknown>;
  const asset = b.assets.find((a) => a.id === req.concept);
  const media = b.media.find((m) => m.id === req.concept);
  if (!asset) throw Error("Unknown creative");
  accepted(asset.id, asset.reviewVersion);
  requireCheck(
    media && ["rights", "funds"].includes(asset.audience),
    "Paid placement requires reviewed music creative and current video",
  );
  const content = asset.reviewVersion;
  const target = req.account + "/" + req.concept;
  tag = content;
  context.account = req.account;
  const account = root + "act_" + req.account + "/";
  if (req.action === "meta-video" || req.action === "meta-poster") {
    const video = req.action === "meta-video";
    destination = account + (video ? "advideos" : "adimages");
    file = asset.id + (video ? ".mp4" : ".png");
    payload = { sha256: video ? media?.sha256 : media?.poster };
  } else if (req.action === "meta-creative") {
    const video = prior("meta-video", target, content),
      poster = prior("meta-poster", target, content);
    requireCheck(
      video?.reference && poster?.reference,
      "Upload this reviewed video and cover first",
    );
    tag = hash([req.page, content]);
    context.page = req.page;
    destination = account + "adcreatives";
    payload = {
      name: asset.campaign + "-" + asset.id,
      object_story_spec: {
        page_id: req.page,
        video_data: {
          video_id: video?.reference,
          image_hash: poster?.reference,
          title: asset.headline,
          message: asset.description,
          call_to_action: {
            type: "LEARN_MORE",
            value: { link: asset.urls.meta },
          },
        },
      },
    };
  } else {
    const creative = log.find(
      (l) =>
        l.action === "meta-creative" &&
        l.target === target &&
        l.context?.page === req.page &&
        l.content === content &&
        l.state === "accepted",
    );
    requireCheck(
      creative?.reference,
      "Create the reviewed page creative first",
    );
    tag = hash([req.adset, req.page, content]);
    context.creative = creative?.reference || "";
    context.adset = req.adset;
    destination = account + "ads";
    payload = {
      name: asset.campaign + "-" + asset.id,
      adset_id: req.adset,
      creative: { creative_id: creative?.reference },
      status: "PAUSED",
    };
  }

  return { destination, target, tag, file, content, payload };
}
