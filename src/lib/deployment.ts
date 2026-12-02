const productionSite = "https://vock-studio-xqfk.vercel.app";
const previewBranch = "vock-portfolio-v2";

export function isPreview(env: Record<string, string | undefined> = process.env) {
  return env.VERCEL_ENV === "preview";
}

export function siteOrigin(env: Record<string, string | undefined> = process.env): string | null {
  if (!isPreview(env)) return productionSite;
  const hostname = env.VERCEL_URL;
  return hostname && /^[a-z0-9][a-z0-9-]*\.vercel\.app$/i.test(hostname) ? "https://" + hostname : null;
}

export function verifyPreviewEnvironment(env: Record<string, string | undefined> = process.env) {
  if (env.VERCEL_GIT_COMMIT_REF === previewBranch && env.VERCEL_ENV !== "preview") {
    throw new Error("The portfolio staging branch must use the Vercel Preview target.");
  }
  if (!isPreview(env)) return;
  if (!env.STAGING_DATABASE_HOST || !env.STAGING_DATABASE_NAME || !env.STAGING_DATABASE_USER) {
    throw new Error("Preview requires an independently configured staging database host, name and user.");
  }

  const allowedOptions = new Set(["sslmode", "sslaccept", "connection_limit", "connect_timeout", "pool_timeout", "pgbouncer"]);
  try {
    const url = new URL(env.DATABASE_URL ?? "");
    if (
      !["postgresql:", "postgres:"].includes(url.protocol) || !url.password || url.hash ||
      url.host !== env.STAGING_DATABASE_HOST ||
      decodeURIComponent(url.pathname) !== "/" + env.STAGING_DATABASE_NAME ||
      decodeURIComponent(url.username) !== env.STAGING_DATABASE_USER ||
      url.searchParams.get("sslmode") !== "require" || url.searchParams.get("sslaccept") !== "strict" ||
      [...url.searchParams.keys()].some((key) => !allowedOptions.has(key) || url.searchParams.getAll(key).length !== 1)
    ) throw new Error();
  } catch {
    throw new Error("Preview DATABASE_URL must match the staging database identity and require verified TLS.");
  }

  if (Buffer.byteLength(env.SESSION_SECRET ?? "") < 32) {
    throw new Error("Preview requires a separate SESSION_SECRET of at least 32 bytes.");
  }
}
