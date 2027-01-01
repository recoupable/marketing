import { z } from "zod";
import { hash, validate } from "./normalize.ts";
import type { Receipt, Request } from "./operations.ts";

export const postOrigin = "https://api.post-bridge.com/v1/";
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,180}$/);
const account = z.number().int().positive().safe();
type PostRequest = Extract<Request, { action: "post" }>;
const post = z.object({
  id,
  caption: z.string(),
  is_draft: z.boolean(),
  social_accounts: z.array(account).length(1),
  media: z.array(z.unknown()).length(0).nullish(),
  status: z.string().optional(),
});
const result = z.object({
  post_id: id,
  social_account_id: account,
  success: z.boolean(),
  platform_data: z.object({ url: z.string().nullish() }).nullish(),
});
const report = z.object({
  post: id,
  company: account,
  concept: id,
  state: z.enum([
    "draft",
    "pending",
    "reported success",
    "failed",
    "published",
    "changed",
  ]),
  url: z.string().optional(),
});
export const postsSchema = z.object({
  asOf: z.iso.date(),
  items: z.array(report),
});
async function get(path: string, token: string, fetcher: typeof fetch) {
  const r = await fetcher(postOrigin + path, {
    headers: { Authorization: "Bearer " + token },
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw Error("PostBridge read failed (" + r.status + ")");
  return r.json();
}
export async function verifyCompany(
  req: PostRequest,
  expected: string,
  token: string,
  fetcher: typeof fetch,
) {
  if (!expected || expected !== String(req.account))
    throw Error("Pin the company LinkedIn account before posting");
  const a = validate(
    z.object({
      id: account,
      platform: z.literal("linkedin"),
      username: z.string(),
      needs_reconnect: z.literal(false),
    }),
    await get("social-accounts/" + expected, token, fetcher),
    "LinkedIn company connection",
  );
  if (a.id !== req.account || a.username !== req.username)
    throw Error("Unexpected LinkedIn account");
}
export function postReceipt(raw: unknown, req: PostRequest, caption: string) {
  const p = validate(post, raw, "PostBridge receipt");
  if (
    p.caption !== caption ||
    p.social_accounts[0] !== req.account ||
    p.is_draft !== (req.mode === "draft")
  )
    throw Error("PostBridge receipt differs from the reviewed post");
  return p.id;
}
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
