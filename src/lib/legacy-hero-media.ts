import { createHash } from "node:crypto";

// Only legacy images already selected for the public homepage, never private media.
const prefix = /^data:image\/(jpeg|png|webp);base64,/;
const pathPattern = /^\/hero\/media\/(?:0|[1-9][0-9]?)\/[a-f0-9]{64}$/;
const MAX_SOURCE_BYTES = 8 * 1024 * 1024;
export const LEGACY_HERO_CACHE = "public, max-age=60, s-maxage=60";

function digest(source: string) {
  return createHash("sha256").update(source, "utf8").digest("hex");
}
export function legacyHeroMediaPath(source: string, index: number): string | null {
  if (!Number.isInteger(index) || index < 0 || index > 99 ||
      source.length > MAX_SOURCE_BYTES || !prefix.test(source)) return null;
  return "/hero/media/" + index + "/" + digest(source);
}
export function isLegacyHeroMediaPath(value: string) {
  return pathPattern.test(value);
}
export function publicHeroImagePaths(json: string): string[] {
  try {
    const entries: unknown = JSON.parse(json || "[]");
    if (!Array.isArray(entries)) return [];
    const seen = new Map<string, string>();
    return entries.flatMap((source, index) => {
      if (typeof source !== "string") return [];
      const existing = seen.get(source);
      if (existing !== undefined) return [existing];
      const path = legacyHeroMediaPath(source, index) ?? source;
      seen.set(source, path);
      return [path];
    });
  } catch { return []; }
}
export function parseLegacyHeroRequest(frame: string, version: string) {
  if (!/^(0|[1-9][0-9]?)$/.test(frame) || !/^[a-f0-9]{64}$/.test(version)) return null;
  return { index: Number(frame), version };
}
export function decodePublicHero(source: unknown, index: number, version: string) {
  if (typeof source !== "string" || legacyHeroMediaPath(source,index) !== "/hero/media/"+index+"/"+version) return null;
  const match = prefix.exec(source);
  if (!match) return null;
  const base64 = source.slice(match[0].length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0) return null;
  const bytes = Buffer.from(base64, "base64");
  if (bytes.toString("base64") !== base64) return null;
  const magic = match[1] === "jpeg" ? bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    : match[1] === "png" ? bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
    : bytes.length >= 12 && bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP";
  return magic ? { bytes, mime: "image/" + match[1] } : null;
}
