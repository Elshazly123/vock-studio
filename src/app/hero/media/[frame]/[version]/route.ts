import { prisma } from "@/lib/prisma";
import { decodePublicHero, parseLegacyHeroRequest, LEGACY_HERO_CACHE } from "@/lib/legacy-hero-media";
import { operationalEvent, safeFailureCode } from "@/lib/observability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
export async function GET(_request: Request, {params}: {params: Promise<{frame:string;version:string}>}) {
  const {frame, version} = await params;
  const parsed = parseLegacyHeroRequest(frame,version);
  if (!parsed) return new Response(null,{status:404,headers:noStore});
  const start = Date.now();
  try {
    // Fetch one current public image only. No arbitrary row, private asset or database field.
    const [row] = await prisma.$queryRaw<{image:string|null}[]>`
      SELECT (CASE WHEN "heroImages" IS JSON ARRAY THEN "heroImages"::jsonb ELSE '[]'::jsonb END -> ${parsed.index}::int) #>> '{}' AS image
      FROM public."SiteSettings" WHERE id='main'
    `;
    const image = decodePublicHero(row?.image,parsed.index,parsed.version);
    if (!image) return new Response(null,{status:404,headers:noStore});
    return new Response(new Uint8Array(image.bytes),{headers:{
      "Cache-Control":LEGACY_HERO_CACHE,
      "Content-Type":image.mime,
      "X-Content-Type-Options":"nosniff",
      "Content-Length":String(image.bytes.length)
    }});
  } catch(error) {
    operationalEvent("hero.public-media","error",start,safeFailureCode(error));
    return new Response(null,{status:503,headers:noStore});
  }
}
