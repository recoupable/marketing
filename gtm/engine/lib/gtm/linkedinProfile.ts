export function linkedinProfile(value: string) {
  const match = value
    .trim()
    .match(
      /^(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/([^/?#\s\\]+)\/?(?:[?#].*)?$/i,
    );
  if (!match) return;
  try {
    const slug = decodeURIComponent(match[1]);
    if (/^[.]+$|[\s/?#\\]|\p{Cc}/u.test(slug)) return;
    return "https://linkedin.com/in/" + encodeURIComponent(slug);
  } catch {
    return;
  }
}

export function profileKey(value: string) {
  return (linkedinProfile(value) || value).toLowerCase().replace(/\/+$/, "");
}
