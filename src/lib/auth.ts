import bcrypt from "bcryptjs";
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE_NAME = "vock_session";
export const SESSION_TTL = 60 * 60 * 24 * 7;

export const teamSelect = {
  id: true, name: true, username: true, isOwner: true,
  canBookings: true, canSets: true, canPricing: true, canTeam: true, canSettings: true, canPortfolio: true, canQuotations: true,
} as const;

export type SessionPayload = {
  id: string;
  name: string;
  username: string;
  isOwner: boolean;
  canBookings: boolean;
  canSets: boolean;
  canPricing: boolean;
  canTeam: boolean;
  canSettings: boolean;
  canPortfolio: boolean;
  canQuotations: boolean;
};

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

type Purpose = "admin" | "booking" | "booking-recovery" | "wallet";

export function assertSigningSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("SESSION_SECRET must contain at least 32 bytes of cryptographically random data");
  }
  return secret;
}

function signature(purpose: Purpose, body: string) {
  return createHmac("sha256", assertSigningSecret()).update(`v2:${purpose}:${body}`).digest();
}

export function signAccess(purpose: Purpose, id: string, ttl: number, version?: number): string {
  const body = Buffer.from(JSON.stringify({ id, version, exp: Math.floor(Date.now() / 1000) + ttl })).toString("base64url");
  return `${body}.${signature(purpose, body).toString("base64url")}`;
}

function readAccess(purpose: Purpose, token?: string): { id: string; version: number } | null {
  if (typeof token !== "string" || token.length > 512 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [body, mac] = token.split(".");
  const supplied = Buffer.from(mac, "base64url");
  if (supplied.length !== 32 || supplied.toString("base64url") !== mac ||
      !timingSafeEqual(signature(purpose, body), supplied)) return null;
  try {
    const { id, exp, version = 0 } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return typeof id === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(id) &&
      Number.isSafeInteger(exp) && exp > Math.floor(Date.now() / 1000) &&
      Number.isSafeInteger(version) && version >= 0 ? { id, version } : null;
  } catch {
    return null;
  }
}

export function verifyAccess(purpose: Purpose, token?: string): string | null {
  return readAccess(purpose, token)?.id ?? null;
}

export function verifyAdminAccess(token?: string) {
  return readAccess("admin", token);
}

export function verifyWalletAccess(token?: string) { return readAccess("wallet",token); }

export const privateCookie = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
} as const;

