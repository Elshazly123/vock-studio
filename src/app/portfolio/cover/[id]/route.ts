import { recordId } from "@/lib/booking-rules";
import {allowPortfolioView} from "@/lib/portfolio-view-policy";
import { canManagePortfolio } from "@/lib/portfolio";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = recordId.safeParse((await params).id);
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (!parsed.success) return new Response(null, { status: 404, headers });
  if(!allowPortfolioView(request.headers,"image"))return new Response(null,{status:403,headers});
  // Fetch the publication state and cover in the same database snapshot.
  // Keep the authorization check before sending any bytes and never cache private previews.
  const row = await prisma.portfolioProject.findUnique({
    where: { id: parsed.data }, select: { publishedAt: true, cover: true },
  });
  if (!row || (!row.publishedAt && !await canManagePortfolio()) || !row.cover) {
    return new Response(null, { status: 404, headers });
  }
  return new Response(new Uint8Array(row.cover), { headers: { ...headers, "Content-Type": "image/webp" } });
}
