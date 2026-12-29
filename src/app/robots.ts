import type { MetadataRoute } from "next";
import { siteUrl } from "@/server/site";

/**
 * Pages say "noindex" while the beta lasts (app/layout.tsx). Crawlers may still read the public ones, which is how
 * they learn that, and how link previews are made.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/admin",
        "/settings",
        "/activity",
        "/add",
        "/login",
        "/welcome",
        "/suspended",
        "/shirt/*/edit",
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
