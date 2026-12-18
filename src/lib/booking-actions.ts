"use server";
import {recordIncident} from "./incidents";

import { bookingReplaySelect, bookingTransitionSelect } from "./read-projections";
import {linkConversionBooking} from "./conversion-db";

import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { DAILY_SLOTS, depositFor, isHoursPackage } from "@/lib/types";
import { getDepositPolicy } from "@/lib/deposit-policy";
import {currentCancellationHours,matchesCancellationQuote,matchesNewCancellationQuote} from "@/lib/cancellation-policy";
import { quoteCoupon, reserveCoupon, couponHoldExpired } from "@/lib/coupon-usage";
import { canAccessBooking, grantBookingAccess } from "@/lib/booking-access";
import { assertSigningSecret, verifyAccess } from "@/lib/auth";
import { normalizeReceipt } from "@/lib/receipt";
import { PUBLIC_LIMITS, limitIp, takePublicLimit, unverifiedBookingLimit, takeBookingLimits } from "@/lib/public-limits";
import { operationalEvent, safeFailureCode } from "@/lib/observability";
import {
  availabilitySnapshot, bookingConflict, couponCode, customerBooking, dateRange, day, overlaps, conflictsWithTurnover, overlapsBlockedDay, phone,
  recordId, serializable, studioToday, isFutureBookingSlot, isCapacityConflict,
} from "@/lib/booking-rules";

export type BookingInput = z.input<typeof customerBooking>;
export type SlotStatus = { time: string; available: boolean; reason?:string };

export async function getAvailableSlots(setId: string, date: string, hours = 1): Promise<SlotStatus[]> {
  if (!recordId.safeParse(setId).success || !day.safeParse(date).success ||
      !Number.isInteger(hours) || hours < 1 || hours > 24) return [];
  const now = new Date();
  const {active,blocked,existing}=await availabilitySnapshot(setId,date);
  if(!active)return [];
  return DAILY_SLOTS.map(time=>{
    const reason=!isFutureBookingSlot(date,time,now)?"past":overlapsBlockedDay(time,hours,blocked)?"closed":
      existing.some(other=>overlaps(time,hours,other))?"booked":
      existing.some(other=>conflictsWithTurnover(time,hours,other))?"turnover":"";
    return {time,available:!reason,reason};
  });
}

export async function validateCoupon(code: string, price: number): Promise<{ error: string } | { discount: number; finalPrice: number }> {
  const parsed = couponCode.safeParse(code);
  if (!parsed.success || !Number.isFinite(price) || price < 0 || price > 1_000_000) return { error: "الكوبون غير صحيح" };
  if(!await limitIp("coupon-ip",PUBLIC_LIMITS.couponIp))return {error:"محاولات كتير، حاول بعد شوية"};
  return quoteCoupon(prisma, parsed.data, price);
}

export async function validateBookingCoupon(code: string, categoryId: string, hours: number): Promise<{ error: string } | { discount: number; finalPrice: number; depositAmount: number }> {
  if (!recordId.safeParse(categoryId).success || !Number.isInteger(hours) || hours<1 || hours>24) return {error:"الباقة غير متاحة"} as const;
  const tier = await prisma.pricingTier.findFirst({where:{categoryId,hours,category:{isActive:true}},select:{price:true,category:{select:{key:true}}}});
  if (!tier || isHoursPackage(tier.category.key,hours)) return {error:"الباقة غير متاحة"} as const;
  const quote = await validateCoupon(code,tier.price);
  if ("error" in quote) return quote;
  return {...quote,depositAmount:depositFor(quote.finalPrice,tier.category.key,await getDepositPolicy())};
}

export async function createBooking(input: BookingInput,conversionVisitId?:string): Promise<{ error: string } | { bookingId: string }> {
  const parsed = customerBooking.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "بيانات غير صحيحة" };
  const { date, couponCode: code, expectedPrice, expectedDeposit, expectedCancellationHours, requestKey, ...data } = parsed.data;

  assertSigningSecret();
  const replay = async (tx: Prisma.TransactionClient): Promise<{bookingId:string}|{error:string}|null> => {
    if(!requestKey)return null;
    const old=await tx.booking.findUnique({where:{requestKey},select:bookingReplaySelect});
    if(!old)return null;
    if(old.setId!==data.setId||old.categoryId!==data.categoryId||old.tierHours!==data.tierHours||
      old.date.toISOString().slice(0,10)!==date||old.startTime!==data.startTime||
      old.customerName!==data.customerName||old.customerPhone!==data.customerPhone||old.customerEmail!==data.customerEmail||
      (old.notes??"")!==(data.notes??"")||(old.couponCode??"")!==(code??"")||
      (expectedPrice!==undefined&&old.price!==expectedPrice)||(expectedDeposit!==undefined&&old.depositAmount!==expectedDeposit)||!matchesCancellationQuote(expectedCancellationHours,old.cancellationHours))
      return {error:"الطلب اتغير. ابدأ حجزًا جديدًا"};
    if(old.status==="cancelled"||(old.status==="pending_deposit"&&Date.now()-old.createdAt.getTime()>=7200000))
      return {error:"الحجز السابق ملغي أو انتهت مهلته. ابدأ حجزًا جديدًا"};
    return {bookingId:old.id};
  };
  const started=Date.now();
  const existing=await replay(prisma);
  if(existing){if("bookingId" in existing)await grantBookingAccess(existing.bookingId);return existing;}
  if(expectedCancellationHours===undefined)return {error:"حدّث الصفحة وراجع سياسة الإلغاء قبل الحجز."};
  if(!await takeBookingLimits(data.customerPhone,data.customerEmail)){
    operationalEvent("booking.create","rejected",started,"rate_limit");return {error:"محاولات حجز كتير، حاول بعد شوية أو تواصل مع الإدارة"};
  }
  // A cheap read rejects already occupied periods without entering the write transaction.
  // The transaction and exclusion constraint are still the authoritative checks.
  if(!isFutureBookingSlot(date,data.startTime))return {error:"اختار ميعاد لسه ماعداش"};
  const snapshot=await availabilitySnapshot(data.setId,date);
  if(!snapshot.active)return {error:"اللوكيشن غير متاح"};
  if(overlapsBlockedDay(data.startTime,data.tierHours,snapshot.blocked)||snapshot.existing.some(other=>conflictsWithTurnover(data.startTime,data.tierHours,other))){
    const previous=await replay(prisma);
    if(previous){if("bookingId" in previous)await grantBookingAccess(previous.bookingId);return previous;}
    operationalEvent("booking.create","rejected",started,"occupied");
    return {error:"الموعد غير متاح. بنسيب ساعة تجهيز بين الحجوزات، اختار موعد تاني"};
  }
  const result = await serializable(async (tx) => {
    const previous=await replay(tx);
    if(previous)return previous;
    if(!isFutureBookingSlot(date,data.startTime))return {error:"اختار ميعاد لسه ماعداش"};
    const [set, tier] = await Promise.all([
      tx.set.findFirst({ where: { id: data.setId, isActive: true }, select: { id: true } }),
      tx.pricingTier.findFirst({
        where: { categoryId: data.categoryId, hours: data.tierHours, category: { isActive: true } },
        select: { price: true, category: { select: { key: true } } },
      }),
    ]);
    if (!set || !tier || isHoursPackage(tier.category.key,data.tierHours)) return { error: "باقة رصيد ساعات — تواصل مع الإدارة" };
    if(!await unverifiedBookingLimit(tx,data.customerPhone,data.customerEmail))return {error:"عندك حجوزات لسه مستنية التحويل أو المراجعة. كملها أو تواصل مع الإدارة."};
    if (!isFutureBookingSlot(date,data.startTime)) return {error:"اختار ميعاد لسه ماعداش"};
    const conflict = await bookingConflict(tx, data.setId, date, data.startTime, data.tierHours);
    if (conflict) return { error: conflict };

    const quote = code ? await quoteCoupon(tx, code, tier.price) : { discount: 0, finalPrice: tier.price };
    if ("error" in quote) return { error: quote.error };
    const [depositPolicy,cancellationHours]=await Promise.all([getDepositPolicy(tx),currentCancellationHours(tx)]);
    const deposit = depositFor(quote.finalPrice, tier.category.key,depositPolicy);
    if(!matchesNewCancellationQuote(expectedCancellationHours,cancellationHours))return {error:"سياسة الإلغاء اتغيرت. حدّث الصفحة وراجع الشروط قبل الحجز."};
    if ((expectedPrice !== undefined && expectedPrice !== quote.finalPrice) || (expectedDeposit !== undefined && expectedDeposit !== deposit))
      return { error: "السعر أو العربون اتغير، راجع الباقة والكوبون قبل تأكيد الحجز" };
    if (code) {
      const reserved = await reserveCoupon(tx,code,tier.price);
      if ("error" in reserved) return {error:reserved.error};
    }
    const booking = await tx.booking.create({
      data: {
        ...data, requestKey, date: dateRange(date).gte, price: quote.finalPrice,
        depositAmount: deposit,cancellationHours,
        status: quote.finalPrice === 0 ? "pending_verification" : "pending_deposit",
        discountAmount: quote.discount, couponCode: code,
      },
      select: { id: true },
    });
    return { bookingId: booking.id };
  }).catch(async error=>{
    const previous=await replay(prisma);
    if(previous)return previous;
    if(isCapacityConflict(error))return {error:"الموعد غير متاح. بنسيب ساعة تجهيز بين الحجوزات، اختار موعد تاني"};
    operationalEvent("booking.create","error",started,safeFailureCode(error));
    await recordIncident("booking.create",error);return {error:"تعذر الحجز مؤقتًا. حاول مرة أخرى"};
  });
  operationalEvent("booking.create","bookingId" in result&&result.bookingId?"ok":"rejected",started);
  if ("bookingId" in result && result.bookingId) {
    await grantBookingAccess(result.bookingId);
    await linkConversionBooking(result.bookingId,conversionVisitId);
  }
  return result as { error: string } | { bookingId: string };
}

export async function redeemBookingAccess(token: string) {
  const id = verifyAccess("booking-recovery", token);
  if (!id || !await prisma.booking.findUnique({ where: { id }, select: { id: true } })) return null;
  await grantBookingAccess(id);
  return id;
}

export async function markTransferSent(bookingId: string, paymentProofUrl: string): Promise<{ error?: string; ok?: boolean }> {
  if (!await canAccessBooking(bookingId)) return { error: "الحجز غير موجود" };
  const started=Date.now();
  if(!await limitIp("proof-ip",PUBLIC_LIMITS.proofIp)||!await takePublicLimit("proof-booking",bookingId,PUBLIC_LIMITS.proofBooking))return {error:"محاولات إرسال كتير، حاول بعد شوية"};
  const proof = await normalizeReceipt(paymentProofUrl);
  if (!proof) return { error: "ارفع صورة صحيحة بصيغة JPEG أو PNG أو WebP، بحد أقصى 512 كيلوبايت" };
  return serializable(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, select: bookingTransitionSelect });
    if (!booking) return { error: "الحجز غير موجود" };
    if (booking.status === "cancelled") return {error:"الحجز ملغي"};
    if (booking.status !== "pending_deposit") return { ok: true };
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
  }).then(result=>{operationalEvent("booking.proof","ok" in result&&result.ok?"ok":"rejected",started);return result;}).catch(async error=>{if(isCapacityConflict(error))return {error:"الميعاد لم يعد متاحًا، تواصل مع الإدارة"};operationalEvent("booking.proof","error",started,safeFailureCode(error));await recordIncident("booking.proof",error);return {error:"تعذر رفع الإيصال. احتفظ بالإيصال وحاول مرة أخرى، بدون تحويل جديد"};});
}

const waitlistInput = z.object({ setId: recordId, date: day, customerName: z.string().trim().min(1).max(150), customerPhone: phone });

export async function joinWaitlist(input: z.input<typeof waitlistInput>): Promise<{ok?:boolean;error?:string}> {
  const parsed = waitlistInput.safeParse(input);
  if (!parsed.success || parsed.data.date < studioToday()) return { error: "بيانات غير صحيحة" };
  const { date, ...details } = parsed.data;
  if (!await prisma.set.findFirst({ where: { id: details.setId, isActive: true }, select: { id: true } })) {
    return { error: "بيانات غير صحيحة" };
  }
  if(!await limitIp("waitlist-ip",PUBLIC_LIMITS.waitlistIp)||!await takePublicLimit("waitlist-phone",details.customerPhone,PUBLIC_LIMITS.waitlistPhone))return {error:"محاولات كتير، حاول بعد شوية"};
  return serializable(async tx=>{
    const dayStart=dateRange(date).gte;
    if(await tx.waitlistEntry.findFirst({where:{setId:details.setId,customerPhone:details.customerPhone,date:dayStart},select:{id:true}}))return {ok:true};
    await tx.waitlistEntry.create({data:{...details,date:dayStart}});return {ok:true};
  });
}
