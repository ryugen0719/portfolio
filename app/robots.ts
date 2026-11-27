import type { MetadataRoute } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://ryugenbox.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/layout-editor", "/api/"],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
