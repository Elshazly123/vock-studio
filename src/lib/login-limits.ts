import { isIP } from "node:net";

export const LOGIN_REQUEST_LIMITS = { global: 600, network: 40, target: 20 } as const;
type TakeLimit = (scope: string, key: string, maximum: number) => Promise<boolean>;

// Only use the platform-controlled single IP, never arbitrary forwarded lists
// supplied by a client. The existing rate store hashes these keys with HMAC.
export function trustedLoginNetwork(value: string | null, vercel: boolean) {
  const ip = value?.trim();
  return vercel && ip && isIP(ip) ? ip : null;
}

export async function admitLogin(username: string, network: string | null, takeLimit: TakeLimit) {
  if (network && !await takeLimit("login:network", network, LOGIN_REQUEST_LIMITS.network)) return false;
  if (!await takeLimit("login:target", username.trim().toLowerCase(), LOGIN_REQUEST_LIMITS.target)) return false;
  return takeLimit("login:global", "all", LOGIN_REQUEST_LIMITS.global);
}
