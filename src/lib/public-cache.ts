import { unstable_cache } from "next/cache";
import { PUBLIC_CACHE_SECONDS, canCachePublicPayload } from "./public-cache-policy";

// Do not memoize a large legacy image payload; preserve the original live response.
class UncacheablePublicPayload extends Error {
  constructor() { super("Public payload is too large or contains inline media"); }
}

export function boundedPublicCache<T>(read: () => Promise<T>, tag: string): () => Promise<T> {
  // Deployment environment is part of the key. Never share preview and production data.
  const environment = process.env.VERCEL_ENV ?? "local";
  const branch = process.env.VERCEL_GIT_COMMIT_REF ?? "local";
  const cached = unstable_cache(async () => {
    const value = await read();
    if (!canCachePublicPayload(value)) throw new UncacheablePublicPayload();
    return value;
  }, [tag, environment, branch], { tags: [tag], revalidate: PUBLIC_CACHE_SECONDS });
  return async () => {
    try { return await cached(); }
    catch (error) {
      if (error instanceof UncacheablePublicPayload) return read();
      throw error;
    }
  };
}
