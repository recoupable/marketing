import type { Input, Grant } from "./schema.ts";
import { fresh } from "./normalize.ts";
export function allowed(
  input: Input,
  email: string,
  domain: string,
  channel: Grant["channel"],
  asOf: string,
) {
  // A grant is specific to a company. A channel opt-out follows the address even
  // if a later import assigns it to a different company.
  const matches = input.permissions.filter(
    (g) => g.email === email && g.channel === channel,
  );
  if (
    !fresh(asOf, input.suppressionsChecked, 1) ||
    matches.some((g) => g.status === "withdrawn")
  )
    return false;
  return matches.some(
    (g) =>
      g.domain === domain &&
      g.confirmed <= asOf &&
      g.expires >= asOf &&
      fresh(asOf, g.workEmailVerified, 30) &&
      g.status === "permitted",
  );
}
