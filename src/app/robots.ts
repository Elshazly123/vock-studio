import { isPreview, siteOrigin } from "@/lib/deployment";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  if (isPreview()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin"],
    },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
