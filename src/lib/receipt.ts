import sharp from "sharp";

const maxBytes = 512 * 1024;
const maxPixels = 4_000_000;
const maxEncoded = Math.ceil(maxBytes / 3) * 4;

export async function normalizeReceipt(value: unknown): Promise<Buffer | null> {
  if (typeof value !== "string" || value.length > maxEncoded + 30) return null;
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match || match[2].length > maxEncoded) return null;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > maxBytes || bytes.toString("base64") !== match[2]) return null;
  try {
    const image = sharp(bytes, { limitInputPixels: maxPixels, failOn: "warning" });
    const metadata = await image.metadata();
    if (metadata.format !== match[1] || (metadata.pages ?? 1) !== 1) return null;
    const safe = await image.rotate().resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" }).jpeg({ quality: 80 }).toBuffer();
    return safe.length <= maxBytes ? safe : null;
  } catch {
    return null;
  }
}
