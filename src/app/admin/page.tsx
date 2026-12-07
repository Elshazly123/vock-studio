import { getLocale } from "@/lib/locale";
import { redirect } from "next/navigation";
import { teamSelect } from "@/lib/auth";
import { getAccountSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";
import { bookingAdminSetSelect } from "@/lib/read-projections";
import { getDepositPolicy } from "@/lib/deposit-policy";
import {queryBookingPage,PAGE_SIZE} from "@/lib/booking-list";
import AdminDashboard from "@/components/AdminDashboard";

export default async function AdminPage() {
  const session = await getAccountSession();
  if (!session) return redirect("/admin/login");
  if (session.mustChangePassword) return redirect("/admin/account");
  const { sessionVersion, mustChangePassword, ...user } = session;

  const bookings = user.canBookings ? await queryBookingPage(1,"","") : {rows:[],total:0,page:1,pageSize:PAGE_SIZE};

  const sets = user.canSets
    ? await prisma.set.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, tag: true, description: true, images: true, isActive: true } })
    : user.canBookings
      ? (await prisma.set.findMany({ orderBy: { name: "asc" }, select: bookingAdminSetSelect })).map(row => ({ ...row, tag: "", description: "", images: "[]" }))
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
      initialBookings={bookings.rows}
      initialBookingTotal={bookings.total}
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
