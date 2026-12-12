import type { Prisma } from "@prisma/client";
import { fromZonedTime } from "date-fns-tz";

export function couponExpiryAt(day: string): Date {
  return fromZonedTime(day + "T23:59:59.999", "Africa/Cairo");
}

export async function activeCouponUses(tx: Prisma.TransactionClient, code: string, now = new Date()) {
  return tx.booking.count({ where: {
    couponCode: code, OR: [
      {status: {in: ["confirmed", "pending_verification"]}},
      {status: "pending_deposit", createdAt: {gte: new Date(now.getTime() - 2 * 60 * 60 * 1000)}},
    ]
  }});
}

export async function quoteCoupon(tx: Prisma.TransactionClient, code: string, price: number): Promise<{ error: string } | { discount: number; finalPrice: number }> {
  const coupon = await tx.coupon.findUnique({where:{code}});
  const now = new Date();
  if (!coupon?.isActive) return {error:"الكوبون غير صحيح"} as const;
  if (coupon.expiresAt && coupon.expiresAt < now) return {error:"الكوبون منتهي"} as const;
  if (coupon.usageLimit !== null && await activeCouponUses(tx, code, now) >= coupon.usageLimit)
    return {error:"الكوبون خلص استخدامه"} as const;
  const value = coupon.type === "percent" ? Math.round(price * coupon.value / 100) : coupon.value;
  const discount = Math.round(Math.max(0,Math.min(price,value))*100)/100;
  return {discount,finalPrice:Math.max(0,Math.round((price-discount)*100)/100)};
}

// Called inside the same serializable transaction as booking creation/reactivation.
// Updating the coupon row forces concurrent reservations to serialize/retry.
export async function reserveCoupon(tx: Prisma.TransactionClient, code: string, price: number): Promise<{ error: string } | { discount: number; finalPrice: number }> {
  const quote = await quoteCoupon(tx,code,price);
  if ("error" in quote) return quote;
  const updated = await tx.coupon.updateMany({where:{code,isActive:true,OR:[{expiresAt:null},{expiresAt:{gte:new Date()}}]},data:{usedCount:{increment:1}}});
  if (!updated.count) return {error:"الكوبون غير متاح"} as const;
  return quote;
}

export function couponHoldExpired(booking: {status:string;createdAt:Date;couponCode:string|null}) {
  return !!booking.couponCode && booking.status==="pending_deposit" && Date.now()-booking.createdAt.getTime()>=2*60*60*1000;
}
