// Query values and fragments can identify a private audience. Keep a narrow
// exception for the language selector on a public, localized company page.
export function publicPage(url: URL) {
  if (url.hash || url.username || url.password || url.port) return false;
  if (!url.search) return true;
  const entries = [...url.searchParams];
  return (
    entries.length === 1 &&
    entries[0][0] === "lang" &&
    /^[a-z]{2,3}(?:-[a-z]{2,4})?$/i.test(entries[0][1])
  );
}
