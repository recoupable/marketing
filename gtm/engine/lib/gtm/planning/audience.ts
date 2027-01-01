import type { Action, Planning, Prepared } from "./context.ts";
import { csv } from "../normalize.ts";
export function planAudience(
  req: Action<"export" | "meta-match">,
  inputs: Planning,
): Prepared {
  const { b, log, context, requireCheck, accepted } = inputs;

  let destination = "";
  let target = "";
  let file = "";
  let method = "POST";
  let payload: Record<string, unknown>;
  const id = req.action === "export" ? req.audience : "match-meta";
  const match = b.lists.matches.find((m) => "match-" + m.channel === id);
  const content = match ? match.version : b.lists.companyVersion;
  accepted(id, content);
  target = id;
  const tag = content;
  requireCheck(
    !!(match ? match.count : b.lists.selected.length),
    "No eligible audience",
  );
  if (req.action === "export") {
    method = "LOCAL";
    file = id + "-" + content.slice(0, 12) + ".csv";
    destination = file;
    payload = {
      csv: match
        ? csv([
            [match.channel === "google" ? "Email" : "email"],
            ...match.digests.map((d) => [d]),
          ])
        : csv([
            ["companyname", "companywebsite"],
            ...b.lists.selected.map((c) => [c.name, "https://" + c.domain]),
          ]),
    };
  } else {
    target = req.account + "/" + req.audience;
    requireCheck(
      !log.some(
        (l) =>
          l.action === "meta-match" &&
          l.target === target &&
          l.state !== "confirmed_no_effect",
      ),
      "Use a new empty audience. Appending would retain withdrawn members.",
    );
    context.origin = "first-party";
    context.exclusive = "true";
    requireCheck(
      match && match.count <= 10000,
      "Review audience size. Split lists above 10,000.",
    );
    destination =
      "https://graph.facebook.com/" +
      req.version +
      "/" +
      req.audience +
      "/users";
    payload = {
      payload: {
        schema: "EMAIL_SHA256",
        data: match?.digests.map((d) => [d]),
      },
    };
  }

  return { destination, target, tag, file, method, content, payload };
}
