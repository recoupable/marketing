import { z } from "zod";
import { hash, validate } from "./normalize.ts";
import type { Receipt } from "./operations.ts";
import { id, post, get } from "./postBridge.ts";
export { verifyCompany, postReceipt, postOrigin } from "./postBridge.ts";
import { result, postsSchema } from "./schemas/post.ts";
export { postsSchema };
export async function readPosts(
  log: Receipt[],
  asOf: string,
  company: string,
  token: string,
  fetcher: typeof fetch = fetch,
) {
  const receipts = log.filter(
    (r) =>
      r.action === "post" && r.state === "accepted" && r.target === company,
  );
  if (!/^[1-9]\d*$/.test(company) || !receipts.length || receipts.length > 250)
    throw Error(
      "Choose a pinned company account with one to 250 local PostBridge receipts",
    );
  const items = [];
  for (const receipt of receipts) {
    const ref = validate(id, receipt.reference, "Post ID");
    const p = validate(
      post,
      await get("posts/" + ref, token, fetcher),
      "Provider post",
    );
    if (p.id !== ref || String(p.social_accounts[0]) !== company)
      throw Error("Post identity mismatch");
    const row = {
      post: ref,
      company: p.social_accounts[0],
      concept: receipt.context?.concept,
    };
    if (hash(p.caption) !== receipt.content) {
      items.push({ ...row, state: "changed" });
      continue;
    }
    if (p.is_draft) {
      items.push({ ...row, state: "draft" });
      continue;
    }
    const data = validate(
      z.object({
        data: z.array(result).max(1),
        meta: z.object({ total: z.number().int().nonnegative() }),
      }),
      await get(
        "post-results?post_id=" + ref + "&platform=linkedin&limit=100",
        token,
        fetcher,
      ),
      "Post results",
    );
    if (data.meta.total !== data.data.length)
      throw Error("Incomplete post results");
    const item = data.data[0];
    if (!item) {
      items.push({ ...row, state: "pending" });
      continue;
    }
    if (item.post_id !== ref || String(item.social_account_id) !== company)
      throw Error("Unexpected account or post result");
    const value = item.platform_data?.url;
    const url = value && URL.canParse(value) ? new URL(value) : undefined;
    const confirmed =
      item.success &&
      url?.protocol === "https:" &&
      ["www.linkedin.com", "linkedin.com"].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^\/(feed\/update|posts)\/[^/]/.test(url.pathname);
    items.push({
      ...row,
      state: !item.success
        ? "failed"
        : confirmed
          ? "published"
          : "reported success",
      url: confirmed ? url!.href : undefined,
    });
  }
  return validate(postsSchema, { asOf, items }, "Post summary");
}
