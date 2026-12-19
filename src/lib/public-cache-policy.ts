// Only anonymous public data may enter these caches. Keep private media and booking data out.
export const PUBLIC_CACHE_SECONDS = 60;
export const PUBLIC_CONTACT_TAG = "vock:public-contact:v1";
export const PUBLIC_HOME_MEDIA_TAG = "vock:public-home-media:v1";
export const PUBLIC_HOME_PRICING_TAG = "vock:home-pricing:v1";
export const PUBLIC_CATALOG_TAG = "vock:public-catalog:v1";
export const PUBLIC_CACHE_MAX_BYTES = 256 * 1024;

// The Next.js data cache is not a media store. Fall back to live reads for inline/large legacy data.
export function canCachePublicPayload(value: unknown): boolean {
  const json = JSON.stringify(value);
  return typeof json === "string" && Buffer.byteLength(json, "utf8") <= PUBLIC_CACHE_MAX_BYTES &&
    !/data:[^,]*;base64,/i.test(json);
}
