// Public catalog only. Never use this for payment proofs, accounts or private portfolio assets.
const hostnamePattern = /^[a-z0-9]{8,80}\.public\.blob\.vercel-storage\.com$/;
const pathPattern = /^\/catalog-images\/[a-f0-9]{64}\.(?:jpg|png|webp)$/;

export function publicCatalogUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && hostnamePattern.test(url.hostname) &&
      !url.port && !url.username && !url.password && !url.search && !url.hash &&
      pathPattern.test(url.pathname) && url.href === value;
  } catch { return false; }
}

export function catalogBlobConfig(env: Record<string,string|undefined> = process.env) {
  if (env.VOCK_CATALOG_STORAGE !== "public-blob") return null;
  if (env.VOCK_VPS_REHEARSAL === "1" || !["preview","production"].includes(env.VERCEL_ENV ?? "")) {
    throw new Error("Public catalog storage requires a managed Vercel environment");
  }
  if (env.VERCEL_GIT_COMMIT_REF !== (env.VERCEL_ENV === "preview" ? "vock-portfolio-v2" : "main")) {
    throw new Error("Wrong catalog deployment branch");
  }
  const preview = env.VOCK_CATALOG_PREVIEW_ORIGIN, production = env.VOCK_CATALOG_PRODUCTION_ORIGIN;
  const validOrigin = (value: string | undefined) => typeof value === "string" &&
    publicCatalogUrl(value + "/catalog-images/" + "a".repeat(64) + ".jpg");
  if (!validOrigin(preview) || !validOrigin(production) || preview === production) {
    throw new Error("Independent public catalog origins are required");
  }
  const origin = (env.VERCEL_ENV === "preview" ? preview : production)!;
  const token = env.VOCK_CATALOG_BLOB_TOKEN;
  // Fail closed for tokens that cannot be associated with the explicitly approved store.
  const match = /^vercel_blob_rw_([A-Za-z0-9]+)_[A-Za-z0-9_-]+$/.exec(token ?? "");
  if (!token || !match || new URL(origin).hostname.split(".")[0] !== match[1].toLowerCase() ||
      token === env.BLOB_READ_WRITE_TOKEN) {
    throw new Error("Dedicated public catalog storage token required");
  }
  return {origin, token};
}
