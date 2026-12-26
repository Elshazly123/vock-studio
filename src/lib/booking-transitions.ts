import type {Prisma} from "@prisma/client";
import {bookingTransitionSelect} from "./read-projections";
import {bookingConflict,isFutureBookingSlot} from "./booking-rules";
import {couponHoldExpired,reserveCoupon} from "./coupon-usage";
export async function confirmBookingInTransaction(tx:Prisma.TransactionClient,bookingId:string,actorId:string,whatsappConsent=false){
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, select: bookingTransitionSelect });
    if (!booking || !["pending_deposit", "pending_verification", "confirmed"].includes(booking.status)) {
      return { error: "الحجز غير موجود" };
    }
    if (booking.status === "confirmed") return { ok: true, newlyConfirmed:false };
    if(!await tx.set.findFirst({where:{id:booking.setId,isActive:true},select:{id:true}}))return {error:"اللوكيشن غير متاح. راجع الطلب مع الإدارة"};
    const conflict = await bookingConflict(tx, booking.setId, booking.date.toISOString().slice(0, 10),
      booking.startTime, booking.tierHours, booking.id);
    if (conflict) return { error: conflict };
    if (couponHoldExpired(booking) && booking.couponCode) {
      const reserved = await reserveCoupon(tx,booking.couponCode,booking.price+booking.discountAmount);
      if ("error" in reserved) return {error:"مهلة الكوبون انتهت ولا يمكن إعادة استخدامه"};
      if (reserved.finalPrice !== booking.price) throw new Error("قيمة الكوبون اتغيرت، راجع الحجز");
    }
    await tx.booking.update({ where: { id: bookingId }, data: { status: "confirmed", ...(whatsappConsent?{whatsappConsentAt:new Date(),whatsappConsentSource:"staff_verified"}:{}) }, select: { id: true } });
    await tx.bookingAudit.create({data:{bookingId,actorId,event:"booking.confirmed",previousStatus:booking.status}});
    return { ok: true, newlyConfirmed:true };

}
export async function submitProofInTransaction(tx:Prisma.TransactionClient,bookingId:string,proof:Buffer){
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, select: bookingTransitionSelect });
    if (!booking) return { error: "الحجز غير موجود" };
    if (booking.status === "cancelled") return {error:"الحجز ملغي"};
    if (booking.status !== "pending_deposit") return { ok: true };
    if(!await tx.set.findFirst({where:{id:booking.setId,isActive:true},select:{id:true}}))return {error:"اللوكيشن غير متاح. لو حوّلت العربون تواصل مع الإدارة بالإيصال"};
    if(!isFutureBookingSlot(booking.date.toISOString().slice(0,10),booking.startTime))return {error:"موعد الحجز بدأ أو انتهى. تواصل مع الإدارة لمراجعة التحويل."};
    const conflict = await bookingConflict(tx, booking.setId, booking.date.toISOString().slice(0, 10),
      booking.startTime, booking.tierHours, booking.id);
    if (conflict) return { error: "الموعد لم يعد متاحًا. لو حوّلت العربون تواصل مع الاستوديو بالإيصال، وما تحوّلش تاني." };
    if (couponHoldExpired(booking) && booking.couponCode) {
      const reserved = await reserveCoupon(tx,booking.couponCode,booking.price+booking.discountAmount);
      if ("error" in reserved) return {error:"مهلة الكوبون انتهت، تواصل مع الإدارة لمراجعة التحويل"};
      if (reserved.finalPrice !== booking.price) throw new Error("Coupon changed; contact administration");
    }
    await tx.booking.update({
      where: { id: bookingId },
      data: { status: "pending_verification", paymentProofUrl: "data:image/jpeg;base64," + proof.toString("base64") },
      select: { id: true },
    });
    return { ok: true };

}
