const productionSite = "https://vockstudio.com";
const developmentSite = "https://vock-studio-xqfk.vercel.app";
const stagingHost = "ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech";
const previewBranch = "vock-portfolio-v2";

export function isPreview(env: Record<string, string | undefined> = process.env) {
  return env.VERCEL_ENV === "preview";
}

export function siteOrigin(env: Record<string, string | undefined> = process.env): string | null {
  if (env.VOCK_VPS_REHEARSAL === "1") return null;
  if (!isPreview(env)) return env.VERCEL_ENV === "production" ? productionSite : developmentSite;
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

  // The staging identity is deliberately pinned to the reviewed isolated
  // database. Matching arbitrary Preview variables alone could otherwise
  // admit a mistakenly copied production connection.
  const approvedStagingHost = env.STAGING_DATABASE_HOST.toLowerCase().replace(/:5432$/, "").replace("-pooler.", ".");
  if (approvedStagingHost !== stagingHost ||
      env.STAGING_DATABASE_NAME !== "vock_staging" ||
      env.STAGING_DATABASE_USER !== "vock_staging_runtime" ||
      env.VOCK_PRODUCTION_DATABASE_URL) {
    throw new Error("Preview must use the approved isolated staging database and no Production database secret.");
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

/** Dedicated credential, never fall back to the legacy owner in production. */
export function applicationDatabaseUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  if (env.VERCEL_ENV !== "production") return env.DATABASE_URL;
  if (!env.VOCK_PRODUCTION_DATABASE_URL) throw new Error("Dedicated Production database connection is missing.");
  return env.VOCK_PRODUCTION_DATABASE_URL;
}

/** Fail closed before building a new Production deployment. Never migrate here. */
export function verifyProductionEnvironment(env: Record<string, string | undefined> = process.env) {
  if (env.VERCEL_ENV !== "production") return;
  if (env.VERCEL_GIT_COMMIT_REF !== "main") throw new Error("Production release requires the reviewed main branch.");
  if (!env.PRODUCTION_DATABASE_HOST || !env.PRODUCTION_DATABASE_NAME || !env.PRODUCTION_DATABASE_USER || !env.PRODUCTION_DATABASE_BRANCH_ID) {
    throw new Error("Production requires independently verified database identity.");
  }
  if (!/^br-[a-z0-9-]+$/.test(env.PRODUCTION_DATABASE_BRANCH_ID) || ["br-super-snow-beoo3eg7","br-steep-fire-bea6gw8f","br-soft-pond-bejcfjkc","br-winter-boat-axjsgwru","br-quiet-glitter-ax0kxyhe"].includes(env.PRODUCTION_DATABASE_BRANCH_ID)) throw new Error("Production branch identity is not a live database.");
  const host = env.PRODUCTION_DATABASE_HOST.toLowerCase();
  if (host === stagingHost || host.replace("-pooler.", ".") === stagingHost ||
      host === env.STAGING_DATABASE_HOST || env.PRODUCTION_DATABASE_NAME === "vock_staging" ||
      env.PRODUCTION_DATABASE_NAME === "vock_recovery" || env.PRODUCTION_DATABASE_USER !== "vock_production_runtime") {
    throw new Error("Production cannot use staging, recovery or privileged database credentials.");
  }
  try {
    const url = new URL(applicationDatabaseUrl(env) ?? "");
    const allowed = new Set(["sslmode","sslaccept","connection_limit","connect_timeout","pool_timeout","pgbouncer"]);
    if (!["postgresql:","postgres:"].includes(url.protocol) || !url.password || url.hash ||
        url.host !== env.PRODUCTION_DATABASE_HOST ||
        decodeURIComponent(url.pathname) !== "/" + env.PRODUCTION_DATABASE_NAME ||
        decodeURIComponent(url.username) !== env.PRODUCTION_DATABASE_USER ||
        url.searchParams.get("sslmode") !== "require" || url.searchParams.get("sslaccept") !== "strict" ||
        [...url.searchParams.keys()].some(k=>!allowed.has(k)||url.searchParams.getAll(k).length!==1)) throw new Error();
  } catch { throw new Error("Dedicated Production database URL must match verified identity and strict TLS."); }
  if (Buffer.byteLength(env.SESSION_SECRET ?? "") < 32) throw new Error("Production SESSION_SECRET is missing or too short.");
  if (env.ACCOUNT_EMAIL_MODE !== "live" || env.ACCOUNT_RECOVERY_ORIGIN !== productionSite ||
      !env.ACCOUNT_EMAIL_FROM || !env.ACCOUNT_EMAIL_API_KEY) {
    throw new Error("Production account email must be configured for the official domain.");
  }
  if (!env.VOCK_PORTFOLIO_STORE_ID || env.VOCK_PORTFOLIO_STORE_ID === "store_KjiI4asl4cCsKN3P" ||
      (env.BLOB_STORE_ID && env.BLOB_STORE_ID !== env.VOCK_PORTFOLIO_STORE_ID)) {
    throw new Error("Production requires independent private portfolio storage.");
  }
}
