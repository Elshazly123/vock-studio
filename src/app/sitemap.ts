import { isPreview, siteOrigin } from "@/lib/deployment";
import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteOrigin();
  if (isPreview() || process.env.VOCK_VPS_REHEARSAL === "1" || !base) return [];
  const [sets, projects] = await Promise.all([
    prisma.set.findMany({ where: { isActive: true }, select: { slug: true } }),
    prisma.portfolioProject.findMany({ where: { publishedAt: { not: null } }, select: { slug: true, updatedAt: true } }),
  ]);

  return [
    { url: base, priority: 1 },
    { url: `${base}/sets`, priority: 0.9 },
    { url: `${base}/portfolio`, priority: 0.9 },
    ...projects.map(({ slug, updatedAt }) => ({ url: `${base}/portfolio/${slug}`, lastModified: updatedAt })),
    { url: `${base}/pricing`, priority: 0.8 },
    { url: `${base}/policy`, priority: 0.3 },
    ...sets.map((s) => ({ url: `${base}/sets/${s.slug}`, priority: 0.7 })),
  ];
}
