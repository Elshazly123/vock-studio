import { cache } from "react";
import { prisma } from "./prisma";
import { parseSet } from "./types";
import { boundedPublicCache } from "./public-cache";
import { PUBLIC_CATALOG_TAG } from "./public-cache-policy";

// Catalog browsing only: never use this in the booking wizard, pricing, availability or mutations.
async function readPublicCatalog() {
  const rows = await prisma.set.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, slug: true, name: true, tag: true, address: true, description: true,
      amenities: true, images: true, nameEn: true, tagEn: true, descriptionEn: true, amenitiesEn: true },
  });
  return rows.map(parseSet);
}
export const getPublicCatalog = cache(boundedPublicCache(readPublicCatalog, PUBLIC_CATALOG_TAG));
