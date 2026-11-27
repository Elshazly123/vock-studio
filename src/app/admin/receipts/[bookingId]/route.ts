import { getCurrentUser } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { recordId } from "@/lib/booking-rules";
import { normalizeReceipt } from "@/lib/receipt";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(_request: Request, { params }: { params: Promise<{ bookingId: string }> }) {
  const id = recordId.safeParse((await params).bookingId);
  if (!id.success || !(await getCurrentUser())?.canBookings) return new Response(null, { status: 404, headers });
  const row = await prisma.booking.findUnique({ where: { id: id.data }, select: { paymentProofUrl: true } });
  const image = await normalizeReceipt(row?.paymentProofUrl);
  if (!image) return new Response(null, { status: 404, headers });
  return new Response(new Uint8Array(image), { headers: { ...headers, "Content-Type": "image/jpeg" } });
}
