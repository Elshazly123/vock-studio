import { unstable_cache } from "next/cache";
import { publicSingleFlight } from "./public-single-flight";
import { PUBLIC_CACHE_SECONDS, canCachePublicPayload } from "./public-cache-policy";

export function boundedPublicCache<T>(read: () => Promise<T>, tag: string): () => Promise<T> {
  const environment = process.env.VERCEL_ENV ?? "local";
  const branch = process.env.VERCEL_GIT_COMMIT_REF ?? "local";
  const cached = unstable_cache(async (): Promise<{ cacheable: true; value: T } | { cacheable: false }> => {
    const value = await read();
    // Never persist oversized/inline legacy media. Cache only a small bypass marker.
    return canCachePublicPayload(value) ? { cacheable: true, value } : { cacheable: false };
  }, [tag, environment, branch], { tags: [tag], revalidate: PUBLIC_CACHE_SECONDS });
  return publicSingleFlight(async () => {
    const result = await cached();
    return result.cacheable ? result.value : read();
  });
}
