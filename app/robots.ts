import type { MetadataRoute } from "next";

const SITE_URL = "https://greviewpilot.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/dashboard/",
          "/super-admin/",
          "/builder/",
          "/auth/",
          // Tokenised customer and short-link flows are not marketing pages.
          "/rv/",
          "/l/",
          "/q/",
          "/r/",
          "/review/",
          "/qr/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
