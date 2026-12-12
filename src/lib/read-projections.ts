// Explicit projections keep large legacy Base64 columns out of unrelated reads.
// No database/schema changes; all names correspond to existing Prisma fields.
export const publicContactSelect = { whatsappNumber: true, address: true, instagramUrl: true, facebookUrl: true, tiktokUrl: true } as const;
export const homeMediaSelect = { instagramPosts: true, heroImages: true, heroVideoUrl: true } as const;
export const paymentSettingsSelect = { transferNumber: true, address: true } as const;
export const bookingSetSelect = { id: true, name: true, nameEn: true, isActive: true } as const;
export const bookingAdminSetSelect = { id: true, name: true, isActive: true } as const;
export function bookingSetName(set: { name: string; nameEn?: string | null }, locale: "ar" | "en") {
  return locale === "en" ? set.nameEn || set.name : set.name;
}
