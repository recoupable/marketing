import { formPath } from "../analyticsLabels.ts";

// The central API appends the validated form source after the visitor's message.
// Older notes may only have a labeled path. Never save the surrounding text.
export function websitePath(body: string) {
  const last = body.trimEnd().split(/\r?\n/).at(-1) ?? "";
  const source = last.match(/^Source:[ \t]*(.*)$/i);
  if (source) return formPath.safeParse(source[1].trim()).data;
  const matches = [
    ...body.matchAll(
      /^(?:Message:[ \t]*)?Website path:[ \t]*([^\r\n]{1,80})\r?$/gim,
    ),
  ];
  if (matches.length !== 1) return;
  return formPath.safeParse(
    matches[0][1]
      .trim()
      .split(/[ \t]+/)
      .at(-1),
  ).data;
}

export function inconsistentPath(note?: string, receipt?: string) {
  return !!note && !!receipt && note !== receipt;
}
