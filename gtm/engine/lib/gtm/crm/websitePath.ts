import { formPath } from "../analyticsLabels.ts";

// Form labels can precede a path. Read only the recognized route, never the brief.
export function websitePath(body: string) {
  const matches = [
    ...body.matchAll(/^Website path:[ \t]*([^\r\n]{1,80})\r?$/gim),
  ];
  if (matches.length !== 1) return;
  const value = matches[0][1]
    .trim()
    .split(/[ \t]+/)
    .at(-1);
  const route = formPath.safeParse(value);
  return route.success ? route.data : undefined;
}
