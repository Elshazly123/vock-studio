import {recordId} from "@/lib/booking-rules";
import { getLocale } from "@/lib/locale";
import { redirect } from "next/navigation";
import { teamSelect } from "@/lib/auth";
import { getAccountSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { bookingAdminSetSelect } from "@/lib/read-projections";
import { getDepositPolicy } from "@/lib/deposit-policy";
import {queryBookingPage,PAGE_SIZE} from "@/lib/booking-list";
import AdminDashboard from "@/components/AdminDashboard";

export default async function AdminPage({searchParams}:{searchParams:Promise<{section?:string;booking?:string;clientBooking?:string;task?:string}>}) {
  const session = await getAccountSession();
  if (!session) return redirect("/admin/login");
  if (session.mustChangePassword) return redirect("/admin/account");
  const { sessionVersion, mustChangePassword, ...user } = session;

  const params=await searchParams;
  const booking=user.canBookings&&params.section==="bookings"&&recordId.safeParse(params.booking).success?params.booking:undefined;
  const customer=user.canBookings&&params.section==="crm"&&recordId.safeParse(params.clientBooking).success?await prisma.booking.findUnique({where:{id:params.clientBooking},select:{customerPhone:true}}):null;
  const task=typeof params.task==="string"&&["review","deposit","follow","due","unpaid","expiry"].includes(params.task)?params.task:undefined;
  const bookings = user.canBookings ? await queryBookingPage(1,booking??"",params.section==="bookings"&&task==="review"?"pending_verification":params.section==="bookings"&&task==="deposit"?"pending_deposit":"") : {rows:[],total:0,page:1,pageSize:PAGE_SIZE};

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

  return (
    <AdminDashboard
      user={user}
      initialSection={params.section}
      initialBookingId={booking}
      initialClientSearch={customer?.customerPhone}
      initialTask={task}
      locale={await getLocale()}
      initialBookings={bookings.rows}
      initialBookingTotal={bookings.total}
      initialSets={sets}
      initialCategories={categories}
      initialDepositPolicy={await getDepositPolicy()}
      initialTeam={team}
      initialBlockedSlots={blockedSlots.map((slot) => ({ ...slot, date: slot.date.toISOString() }))}
    />
  );
}

