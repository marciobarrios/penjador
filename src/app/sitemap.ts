import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/site";
import { publicPaths } from "@/server/sitemap";

// Read on every request: something made private leaves at once.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const paths = ["/", "/explore", "/lists", "/about", "/privacy", ...(await publicPaths())];
  return paths.map((path) => ({ url: `${base}${path}` }));
}
