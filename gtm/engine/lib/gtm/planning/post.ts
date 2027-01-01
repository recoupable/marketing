import type { Action, Planning, Prepared } from "./context.ts";
import { hash } from "../normalize.ts";
import { postOrigin } from "../posts.ts";
export function planPost(req: Action<"post">, inputs: Planning): Prepared {
  const { b, accepted, context } = inputs;

  const asset = b.assets.find((a) => a.id === req.concept);
  if (!asset) throw Error("Choose an existing concept");
  accepted(asset.id, asset.reviewVersion);
  const target = String(req.account);
  const content = hash(asset.post);
  const tag = content;
  context.concept = asset.id;
  context.username = req.username;
  context.funnel = "F11";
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
