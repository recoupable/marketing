import type { Action, Planning, Prepared } from "./context.ts";
import { hash, key } from "../normalize.ts";
export function planLookup(req: Action<"enrich">, inputs: Planning): Prepared {
  const { b, requireCheck, context } = inputs;

  const a = b.map.accounts.find((x) => x.id === req.account);
  const person = a?.buyers.find((x) => key(x.name) === key(req.name));
  if (!a || !person)
    throw Error("Select a reviewed account and exact public buyer");
  requireCheck(
    a.ready &&
      ["A", "B"].includes(a.tier) &&
      ["buyer", "champion"].includes(person.role),
    "Resolve fit, evidence, identity and relationship before spending a credit",
  );
  requireCheck(
    !person.workEmail && person.reason === "Verify work email",
    "Skip already resolved and held contacts",
  );
  const profile = person.profile;
  const parts = person.name.trim().split(/\s+/);
  const byProfile =
    profile &&
    /^https:\/\/(www\.)?linkedin\.com\/in\/[a-z0-9%_-]+\/?$/i.test(profile);
  if (!byProfile)
    requireCheck(
      parts.length === 2,
      "Provide a verified professional profile for ambiguous names",
    );
  const path = byProfile ? "from-linkedin" : "from-person";
  const destination = "https://app.getleads.io/api/v1/enrich/" + path;
  const payload = byProfile
    ? { items: [{ linkedin_url: profile }], limit_per_item: 1 }
    : {
        items: [
          {
            first_name: parts[0],
            last_name: parts[1],
            email_domain: a.domain,
            company_name: a.name,
          },
        ],
      };
  const target = a.domain;
  const tag = hash([person.name, path]);
  const content = hash([person.source, person.title, person.checked]);
  context.limit = "1 plan credit";

  return { destination, target, tag, content, payload };
}
