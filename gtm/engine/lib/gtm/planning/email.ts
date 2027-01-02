import type { Action, Planning, Prepared } from "./context.ts";

export function planEmail(req: Action<"email">, inputs: Planning): Prepared {
  const { b, src, log, now, context, requireCheck, accepted } = inputs;

  const draft = b.drafts.find((d) => d.id === req.draft);
  if (!draft) throw Error("No current draft");
  accepted(draft.id, draft.version);
  requireCheck(
    draft.eligible && draft.recipient && draft.sender,
    "Confirm sender, work address, contact preferences and account",
  );
  const checked = now.valueOf() - Date.parse(req.inboxChecked);
  requireCheck(
    checked >= 0 && checked <= 3600000,
    "Confirm the latest inbox and no-reply check within one hour",
  );
  const target = draft.recipient || "unresolved";
  const tag = req.step;
  const content = draft.version;
  const destination = "https://api.resend.com/emails";
  const first = log.find(
    (l) =>
      l.action === "email" &&
      l.target === target &&
      l.tag === "first" &&
      l.state === "accepted",
  );
  if (req.step === "second") {
    requireCheck(
      first?.reference &&
        first.content === draft.version &&
        now.valueOf() - Date.parse(first.at) >= 5 * 86400000,
      "Follow-up requires the same reviewed version and a first send at least five days ago",
    );
    if (first?.reference) context.firstSend = first.reference;
  }
  requireCheck(
    !src.input.events.some(
      (e) =>
        !e.test &&
        e.journey === draft.account &&
        [
          "reply",
          "meeting",
          "held",
          "proposal",
          "qualified",
          "opportunity",
          "won",
          "lost",
        ].includes(e.kind),
    ),
    "A recorded response or sales outcome stops this sequence",
  );
  const payload = {
    from: draft.sender,
    to: [draft.recipient],
    subject: draft.subject,
    text: draft[req.step],
  };

  return { destination, target, tag, content, payload };
}
