import { fresh, hash } from "../normalize.ts";
import { allowed } from "../contacts.ts";
import type { AccountEvidence } from "./evidence.ts";
import { buying, type AccountIndex } from "./indexes.ts";
export function eligibility(
  evidence: AccountEvidence,
  index: AccountIndex,
  crmCurrent: boolean,
) {
  const { a, matches, relations, suppressed, hold, buyer, selected, counted } =
    evidence;
  const host = a.domain;
  const { input, asOf } = index;
  const flags: string[] = [];
  if (suppressed) flags.push("Protected or held account");
  if (hold) flags.push("Resolve identity, group or relationship");
  if (!buying.includes(a.segment))
    flags.push("Separate research or referral route");
  if (a.status !== "verified" || !fresh(asOf, a.checked, 30))
    flags.push("Refresh company evidence");
  if (relations.length && !a.group) flags.push("Review related companies");
  if (!buyer) flags.push("Confirm buyer and role");
  if (!counted.length) flags.push("Find a current signal");
  if (!crmCurrent) flags.push("Refresh both CRM sources and exclusions");
  if (
    selected.length &&
    !counted.some(
      (e) => e.source === selected[0].source && e.at === selected[0].at,
    )
  )
    flags.push("Review stale outreach evidence");
  const ordered = [...matches].sort((a, b) => a.link.localeCompare(b.link));
  const ownerVersion = hash([host, ordered]);
  const reviews = input.ownerReviews.filter((r) => r.domain === host);
  // Reviews carry dates, not times. A hold on the most recent day always wins.
  const latest = reviews.reduce(
    (date, r) => (r.checked > date ? r.checked : date),
    "",
  );
  const needsOwner =
    !!(matches.length || reviews.length) &&
    (!fresh(asOf, latest, 7) ||
      reviews.some(
        (r) =>
          r.checked === latest &&
          (r.state !== "clear" || r.version !== ownerVersion),
      ));
  if (needsOwner) flags.push("Check with the account owner");
  const ready = flags.length === 0;
  const email = buyer?.workEmail;
  const channels = (["email", "meta", "google", "linkedin"] as const).filter(
    (c) => ready && email && allowed(input, email, host, c, asOf),
  );
  const action = suppressed
    ? "Account owner review"
    : hold
      ? "Resolve identity"
      : needsOwner
        ? "Check with the account owner"
        : flags[0] ||
          (!email
            ? "Verify work email"
            : !channels.length
              ? "Check channel permissions"
              : "Review outreach");

  return { flags, needsOwner, ownerVersion, ready, channels, action };
}
