import type { Ranked } from "./mapAccounts.ts";
import type { Input } from "./schema.ts";
import { hash } from "./normalize.ts";
import { chooseOffer, offers } from "./offers.ts";

export function outreach(account: Ranked, input: Input) {
  if (!account.draftable || !account.signal || !account.buyer) return;
  const person = account.buyer;
  const edit = input.edits.find((e) => e.domain === account.domain);
  const stale =
    edit &&
    (account.signal.source !== edit.source || account.signal.at !== edit.at);
  if (stale) return;
  const angle = edit?.offer ?? chooseOffer(account);
  if (!angle) return;
  const example = offers[angle];
  const recipient = person.workEmail;
  const sender = input.sender;
  const hello = "Hi " + person.name.split(/\s+/)[0] + ",\n\n";
  const sign = sender
    ? "\n\n" +
      sender.name +
      "\n" +
      sender.postal +
      "\nUnsubscribe: " +
      sender.unsubscribe
    : "";
  const intro = account.signal.fact.trim();
  const first =
    hello +
    (edit?.first ??
      intro +
        "\n\n" +
        example.decision +
        "\n\nCould I send a one-page example with fictional data?") +
    sign;
  const second =
    hello +
    (edit?.second ??
      "Here’s the question the example works through. " +
        example.title +
        "\n\n" +
        example.pilot +
        " Who handles that review on your team?") +
    sign;
  const channel = "email";
  const payload = {
    channel,
    sender: sender?.email,
    recipient,
    subject: edit?.subject ?? example.service,
    first,
    second,
    call:
      edit?.call ??
      "I saw the news about " +
        account.name +
        ". How do you handle " +
        example.service.toLowerCase() +
        " today?",
    account: account.id,
    source: account.signal.source,
    person: person.name,
    role: person.title,
    observedAt: account.signal.at,
    fact: account.signal.fact,
    roleSource: person.source,
    roleChecked: person.checked,
    angle,
    service: example.service,
    scope: example.pilot,
    exampleVersion: hash(example),
  };
  return {
    ...payload,
    version: hash([payload, account.flags, account.action, account.channels]),
    domain: account.domain,
    company: account.name,
    eligible: !!(sender && recipient && account.channels.includes(channel)),
    reason: !sender
      ? "Confirm sending identity, contact details and unsubscribe URL"
      : account.action,
  };
}
