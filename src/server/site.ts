import "server-only";

/** Where the app lives, for addresses that must be complete: the sitemap and robots.txt. */
export function siteUrl(): string {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return process.env.SITE_URL ?? (host === undefined ? "http://localhost:3000" : `https://${host}`);
}
