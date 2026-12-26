import { cache } from "react";
import { boundedPublicCache } from "./public-cache";
import { PUBLIC_CONTACT_TAG, PUBLIC_HOME_MEDIA_TAG } from "./public-cache-policy";
import { prisma } from "./prisma";
import { publicHeroImagePaths } from "./legacy-hero-media";
import type { SiteSettingsData } from "./types";
import { publicContactSelect, paymentSettingsSelect, adminSettingsSelect } from "./read-projections";

export type ContactSettings = Pick<SiteSettingsData, keyof typeof publicContactSelect>;

const DEFAULTS: SiteSettingsData = {
  whatsappNumber: "201036263424",
  address: "18 شارع عزت سلامة، مدينة نصر، القاهرة",
  transferNumber: "01005523731",
  instagramUrl: null,
  facebookUrl: null,
  tiktokUrl: null,
  instagramPosts: [],
  heroImages: [],
  heroVideoUrl: null,
};

function safeArray(json: string): string[] {
  try {
    const parsed = JSON.parse(json || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function safeUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function contactFrom(row: ContactSettings): ContactSettings {
  return {
    whatsappNumber: row.whatsappNumber,
    address: row.address,
    instagramUrl: safeUrl(row.instagramUrl),
    facebookUrl: safeUrl(row.facebookUrl),
    tiktokUrl: safeUrl(row.tiktokUrl),
  };
}

function mediaFrom(row: { instagramPosts: string; heroImages: string; heroVideoUrl: string | null }) {
  return {
    instagramPosts: safeArray(row.instagramPosts).filter((post) => {
      const url = safeUrl(post);
      return url !== null && ["www.instagram.com", "instagram.com"].includes(new URL(url).hostname);
    }),
    heroImages: safeArray(row.heroImages),
    heroVideoUrl: safeUrl(row.heroVideoUrl),
  };
}

// Shared anonymous cache plus request-local memoization; excludes transfer number and media.
export const getContactSettings = cache(boundedPublicCache(async (): Promise<ContactSettings> => {
  const row = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: publicContactSelect });
  return contactFrom(row ?? DEFAULTS);
}, PUBLIC_CONTACT_TAG));

export const getPaymentSettings = cache(async () => {
  const row = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: paymentSettingsSelect });
  return row ?? { transferNumber: DEFAULTS.transferNumber, address: DEFAULTS.address };
});

// Keep large legacy hero images out of normal homepage reads when set photos are available.
const getPublicHomeMedia = boundedPublicCache(async () => {
  // Preserve admin-selected hero images. The unchanged original six public JPEG files
  // can be served from static assets without transferring legacy Base64 from the database.
  const [row]=await prisma.$queryRaw<{instagramPosts:string;heroImages:string;heroVideoUrl:string|null}[]>`
    SELECT "instagramPosts","heroVideoUrl",CASE WHEN md5("heroImages")=${"3015232086518ed149c5b630ae361fe8"} THEN ${"[\"/images/hero/scene-1.jpg\",\"/images/hero/scene-2.jpg\",\"/images/hero/scene-3.jpg\",\"/images/hero/scene-4.jpg\",\"/images/hero/scene-5.jpg\",\"/images/hero/scene-6.jpg\"]"} ELSE "heroImages" END AS "heroImages" FROM public."SiteSettings" WHERE id='main'
  `;
  return row ? { ...mediaFrom(row), heroImages: publicHeroImagePaths(row.heroImages) } : { instagramPosts: [], heroImages: [], heroVideoUrl: null };
}, PUBLIC_HOME_MEDIA_TAG);
export const getFallbackHeroImages = cache(async () => {
  const row=await prisma.siteSettings.findUnique({where:{id:"main"},select:{heroImages:true}});
  return safeArray(row?.heroImages??"[]");
});
export const getHomeSettings = cache(async () => {
  const [contact, media] = await Promise.all([getContactSettings(), getPublicHomeMedia()]);
  return { ...contact, ...media };
});

// Admin settings use request-local memoization only. No cross-request cache:
// changes remain visible on the next render; never cache bookings or authorization.
export const getSettings = cache(async (): Promise<SiteSettingsData> => {
  const row = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: adminSettingsSelect });
  if (!row) return DEFAULTS;
  return { ...contactFrom(row), transferNumber: row.transferNumber, ...mediaFrom(row) };
});
