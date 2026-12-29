const ORIGIN = "http://app.invalid";

/** Only paths inside the app, so a crafted link cannot send people elsewhere after signing in. */
export function safePath(next: string): string {
  // Browsers drop tabs and line breaks from URLs, so the check runs on what they would end up with.
  const url = next.startsWith("/") && URL.canParse(next, ORIGIN) ? new URL(next, ORIGIN) : null;
  if (url === null || url.origin !== ORIGIN || url.pathname.startsWith("//")) {
    return "/";
  }
  return `${url.pathname}${url.search}${url.hash}`;
}
