import { getLocale } from "@/lib/locale";
import { redirect } from "next/navigation";
import { teamSelect } from "@/lib/auth";
import { getAccountSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { getDepositPolicy } from "@/lib/deposit-policy";
import AdminDashboard from "@/components/AdminDashboard";

export default async function AdminPage() {
  const session = await getAccountSession();
  if (!session) return redirect("/admin/login");
  if (session.mustChangePassword) return redirect("/admin/account");
  const { sessionVersion, mustChangePassword, ...user } = session;

  const bookings = user.canBookings
    ? await prisma.booking.findMany({ orderBy: { date: "asc" }, select: {
      id: true, customerName: true, customerPhone: true, date: true, startTime: true,
      depositAmount: true, status: true, tierHours: true, paymentProofUrl: true, createdAt: true,
      set: { select: { name: true } }, category: { select: { label: true } },
    } })
    : [];

  const sets = user.canSets || user.canBookings
    ? await prisma.set.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, tag: true, description: true, images: true, isActive: true } })
    : [];

  const blockedSlots = user.canBookings
    ? await prisma.blockedSlot.findMany({ orderBy: { date: "asc" } })
    : [];

  const categories = user.canPricing || user.canBookings
    ? await prisma.pricingCategory.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, key: true, label: true, isActive: true,
      tiers: { orderBy: { hours: "asc" }, select: { id: true, hours: true, price: true, original: true } } } })
    : [];

  const team = user.canTeam ? await prisma.teamMember.findMany({ orderBy: { createdAt: "asc" }, select: teamSelect }) : [];
  const settings = user.canSettings ? await getSettings() : null;

  return (
    <AdminDashboard
      user={user}
      locale={await getLocale()}
      initialBookings={bookings.map((booking) => ({
        ...booking, date: booking.date.toISOString(), createdAt: booking.createdAt.toISOString(),
        paymentProofUrl: booking.paymentProofUrl ? `/admin/receipts/${booking.id}` : null,
      }))}
      initialSets={sets}
      initialCategories={categories}
      initialDepositPolicy={await getDepositPolicy()}
      initialTeam={team}
      initialBlockedSlots={blockedSlots.map((slot) => ({ ...slot, date: slot.date.toISOString() }))}
      initialSettings={
        settings ?? {
          whatsappNumber: "",
          address: "",
          transferNumber: "",
          instagramUrl: null,
          facebookUrl: null,
          tiktokUrl: null,
          instagramPosts: [],
          heroImages: [],
          heroVideoUrl: null,
        }
      }
    />
  );
}
