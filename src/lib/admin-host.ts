// Exact host comparison; do not trust arbitrary forwarded-host headers.
export const ADMIN_HOST = "manage.vockstudio.com";
export const PUBLIC_ORIGIN = "https://vockstudio.com";
export const ADMIN_ORIGIN = "https://" + ADMIN_HOST;
export function adminHostAllowed(host: string | null, env = process.env.VERCEL_ENV) {
  return env !== "production" || host?.toLowerCase() === ADMIN_HOST;
}
export function isAdminHost(host: string | null) { return host?.toLowerCase() === ADMIN_HOST; }
export function isPrivateAdminPath(path: string) {
  // Decode once to reject encoded spellings of the protected prefix.
  let decoded: string;
  try { decoded = decodeURIComponent(path); } catch { return true; }
  return /^\/(admin|portfolio\/upload)(\/|$)/i.test(decoded);
}
export function customerOrigin(origin: string) {
  return origin === ADMIN_ORIGIN ? PUBLIC_ORIGIN : origin;
}
