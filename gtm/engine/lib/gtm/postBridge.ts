import { z } from "zod";
import { validate } from "./normalize.ts";
import type { Request } from "./operations.ts";

export const postOrigin = "https://api.post-bridge.com/v1/";
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,180}$/);
export const account = z.number().int().positive().safe();
type PostRequest = Extract<Request, { action: "post" }>;
export const post = z.object({
  id,
  caption: z.string(),
  is_draft: z.boolean(),
  social_accounts: z.array(account).length(1),
  media: z.array(z.unknown()).length(0).nullish(),
  status: z.string().optional(),
});
export async function get(
  path: string,
  token: string,
  fetcher: typeof fetch,
): Promise<unknown> {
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
