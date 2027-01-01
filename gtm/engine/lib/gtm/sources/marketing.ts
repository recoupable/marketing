import { website } from "../website.ts";
import { readPosts, postsSchema } from "../posts.ts";
import { operations } from "../operations.ts";
import { readInsights } from "../insights.ts";
import { readStripe } from "../stripe.ts";
import { validate } from "../normalize.ts";
import type { ReadContext } from "./context.ts";
export async function readMarketing({
  flags,
  dir,
  staged,
  need,
  get,
  asOf,
}: ReadContext) {
  if (flags.web)
    staged.set(
      "web.json",
      await website(
        need("GTM_VERCEL_PROJECT_ID"),
        need("GTM_VERCEL_TEAM_ID"),
        asOf,
      ),
    );
  if (flags.posts)
    staged.set(
      "posts.json",
      await readPosts(
        operations(dir),
        asOf,
        need("GTM_POSTBRIDGE_COMPANY_ID"),
        need("GTM_POSTBRIDGE_READ_TOKEN"),
      ),
    );
  const posts = validate(
    postsSchema.optional(),
    get("posts.json"),
    "LinkedIn post receipts",
  );
  if (flags.insights)
    staged.set(
      "insights.json",
      await readInsights(
        dir.get("ads.json"),
        need("GTM_META_READ_TOKEN"),
        asOf,
      ),
    );
  if (flags.payments)
    staged.set(
      "payments.json",
      await readStripe(
        dir.get("charges.json"),
        need("GTM_STRIPE_READ_TOKEN"),
        true,
      ),
    );
  return posts;
}
