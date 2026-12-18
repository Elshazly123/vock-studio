import { availabilitySnapshot, conflictsWithTurnover, overlapsBlockedDay, isFutureBookingSlot } from "@/lib/booking-rules";
import { canAccessBooking } from "@/lib/booking-access";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import DepositPayment from "@/components/DepositPayment";
import { hoursLabel } from "@/lib/types";
import { getPaymentSettings } from "@/lib/settings";
import { getLocale } from "@/lib/locale";

export default async function ConfirmBookingPage({ params }: { params: Promise<{ bookingId: string }> }) {
  const { bookingId } = await params;
  if (!await canAccessBooking(bookingId)) notFound();
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true, setId: true, date: true, customerName: true, tierHours: true, startTime: true, depositAmount: true, cancellationHours:true, status: true,
      set: { select: { name: true, nameEn: true } }, category: { select: { label: true, labelEn: true } },
    },
  });
  if (!booking) notFound();

  const settings = await getPaymentSettings();
  const locale = await getLocale();
  if (booking.status === "pending_deposit") {
    const day = booking.date.toISOString().slice(0, 10);
    const snapshot = await availabilitySnapshot(booking.setId, day);
    if (!snapshot.active || !isFutureBookingSlot(day, booking.startTime) ||
        overlapsBlockedDay(booking.startTime, booking.tierHours, snapshot.blocked) ||
        snapshot.existing.some(other => conflictsWithTurnover(booking.startTime, booking.tierHours, other))) {
      return <section className="mx-auto max-w-lg px-5 py-16 text-center" role="alert">
        {locale === "ar" ? "الموعد لم يعد متاحًا. ما تحوّلش عربون. لو حوّلت بالفعل، تواصل مع الاستوديو بإيصال التحويل." :
          "This slot is no longer available. Do not pay. If you already paid, contact the studio with your receipt."}
      </section>;
    }
  }
  const categoryLabel = locale === "ar" ? booking.category.label : booking.category.labelEn || booking.category.label;
  const packageName = `${categoryLabel} · ${booking.tierHours} ${hoursLabel(booking.tierHours, locale)}`;
  const setName = locale === "ar" ? booking.set.name : booking.set.nameEn || booking.set.name;

  return (
    <section className="mx-auto max-w-lg px-5 py-16">
      <p className="mb-5 text-center text-sm text-neutral-300">{locale==="ar"?"احتفظ بالصفحة لمتابعة حالة طلبك على نفس الجهاز.":"Keep this page to check your request on this device."} <a className="text-orange-300 underline" href={"/book/confirm/"+booking.id}>{locale==="ar"?"تحديث الحالة":"Refresh status"}</a></p>
      <DepositPayment
        bookingId={booking.id}
        setName={setName}
        packageName={packageName}
        date={booking.date.toISOString().slice(0, 10)}
        startTime={booking.startTime}
        durationHours={booking.tierHours}
        depositAmount={booking.depositAmount} cancellationHours={booking.cancellationHours}
        customerName={booking.customerName}
        initialStatus={booking.status}
        transferNumber={settings.transferNumber}
        address={settings.address}
        locale={locale}
      />
    </section>
  );
}
