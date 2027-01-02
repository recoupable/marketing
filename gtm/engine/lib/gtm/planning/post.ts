import type { Action, Planning, Prepared } from "./context.ts";
import { hash } from "../normalize.ts";
import { postOrigin } from "../posts.ts";
export function planPost(req: Action<"post">, inputs: Planning): Prepared {
  const { b, log, accepted, requireCheck, context } = inputs;

  const asset = b.assets.find((a) => a.id === req.concept);
  if (!asset) throw Error("Choose an existing concept");
  accepted(asset.id, asset.reviewVersion);
  const target = String(req.account);
  const content = hash(asset.post);
  const tag = hash([content, req.mode]);
  // Preserve replay protection for earlier receipts keyed by caption only.
  requireCheck(
    !log.some(
      (entry) =>
        entry.action === "post" &&
        entry.target === target &&
        entry.content === content &&
        entry.state !== "confirmed_no_effect" &&
        !(
          req.mode === "publish" &&
          entry.state === "accepted" &&
          entry.context?.mode === "draft"
        ),
    ),
    "Reconcile this company post before retrying or preparing another copy",
  );
  context.concept = asset.id;
  context.username = req.username;
  context.funnel = asset.funnel;
  context.campaign = asset.campaign;
  context.sourceFunnel = "F11";
  context.platform = "linkedin";
  context.mode = req.mode;
  const destination = postOrigin + "posts";
  const payload = {
    caption: asset.post,
    social_accounts: [req.account],
    is_draft: req.mode === "draft",
    use_queue: false,
  };

  return { destination, target, tag, content, payload };
}
