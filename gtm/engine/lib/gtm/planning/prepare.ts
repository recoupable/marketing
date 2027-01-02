import type { Request } from "../operations.ts";
import type { Planning, Prepared } from "./context.ts";
import { planTask } from "./task.ts";
import { planAdmission } from "./admission.ts";
import { planLookup } from "./lookup.ts";
import { planPost } from "./post.ts";
import { planEmail } from "./email.ts";
import { planAudience } from "./audience.ts";
import { planPlacement } from "./placement.ts";
import { planCreative } from "./creative.ts";

export function prepare(req: Request, context: Planning): Prepared {
  switch (req.action) {
    case "task":
      return planTask(req, context);
    case "admit":
      return planAdmission(req, context);
    case "enrich":
      return planLookup(req, context);
    case "post":
      return planPost(req, context);
    case "email":
      return planEmail(req, context);
    case "export":
    case "meta-match":
      return planAudience(req, context);
    case "meta-launch":
    case "meta-pause":
      return planPlacement(req, context);
    case "meta-video":
    case "meta-poster":
    case "meta-creative":
    case "meta-ad":
      return planCreative(req, context);
  }
}
