import { isPreview, siteOrigin } from "@/lib/deployment";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  if (isPreview() || process.env.VOCK_VPS_REHEARSAL === "1") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin"],
    },
    sitemap: `${siteOrigin()}/sitemap.xml`,
  };
}
