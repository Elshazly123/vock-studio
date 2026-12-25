// Exact host comparison; do not trust arbitrary forwarded-host headers.
export const ADMIN_HOST = "manage.vockstudio.com";
export const PUBLIC_ORIGIN = "https://vockstudio.com";
export const ADMIN_ORIGIN = "https://" + ADMIN_HOST;
export function adminHostAllowed(host: string | null, env = process.env.VERCEL_ENV) {
  return env !== "production" || host?.toLowerCase() === ADMIN_HOST;
}
export function isAdminHost(host: string | null) { return host?.toLowerCase() === ADMIN_HOST; }
export function isPrivateAdminPath(path: string) {
  // Classify normalized and encoded spellings conservatively. Do not rely on
  // a redirect or on the router normalizing an alternate separator.
  let decoded = path;
  try {
    for (let i = 0; i < 2; i++) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch { return true; }
  const segments: string[] = [];
  for (const part of decoded.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") segments.pop();
    else segments.push(part);
  }
  return /^\/(admin|portfolio\/upload)(\/|$)/i.test("/" + segments.join("/"));
}
export function customerOrigin(origin: string) {
  return origin === ADMIN_ORIGIN ? PUBLIC_ORIGIN : origin;
}
