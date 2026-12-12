import { cache } from "react";
import { prisma } from "./prisma";
import type { SiteSettingsData } from "./types";
import { publicContactSelect, homeMediaSelect, paymentSettingsSelect, adminSettingsSelect } from "./read-projections";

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

// Public layout and structured data share one small read per server render.
export const getContactSettings = cache(async (): Promise<ContactSettings> => {
  const row = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: publicContactSelect });
  return contactFrom(row ?? DEFAULTS);
});

export const getPaymentSettings = cache(async () => {
  const row = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: paymentSettingsSelect });
  return row ?? { transferNumber: DEFAULTS.transferNumber, address: DEFAULTS.address };
});

// Only the homepage needs hero media. The layout and public portfolio never read these columns.
export const getHomeSettings = cache(async () => {
  const [contact, row] = await Promise.all([
    getContactSettings(),
    prisma.siteSettings.findUnique({ where: { id: "main" }, select: homeMediaSelect }),
  ]);
  return { ...contact, ...(row ? mediaFrom(row) : { instagramPosts: [], heroImages: [], heroVideoUrl: null }) };
});

// React Server Component request-local memoization only. No cross-request cache:
// changes remain visible on the next render; never cache bookings or authorization.
export const getSettings = cache(async (): Promise<SiteSettingsData> => {
  const row = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: adminSettingsSelect });
  if (!row) return DEFAULTS;
  return { ...contactFrom(row), transferNumber: row.transferNumber, ...mediaFrom(row) };
});
