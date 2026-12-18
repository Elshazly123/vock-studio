import { Prisma } from "@prisma/client";
import { formatInTimeZone } from "date-fns-tz";
import { z } from "zod";
import { prisma } from "./prisma";
import { DAILY_SLOTS } from "./types";

export const recordId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
});
export const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const phone = z.string().regex(/^01[0125][0-9]{8}$/, "رقم الموبايل غير صحيح");
export const couponCode = z.string().trim().min(1).max(80).transform((value) => value.toUpperCase());
export const bookingFields = z.object({
  setId: recordId,
  categoryId: recordId,
  tierHours: z.number().int().min(1).max(24),
  customerName: z.string().trim().min(2, "الاسم قصير جدًا").max(150),
  customerPhone: phone,
  customerEmail: z.string().trim().email("الإيميل غير صحيح").max(254),
  date: day,
  startTime: time,
  notes: z.string().max(2000).optional(),
});

export const customerBooking = bookingFields.extend({
  startTime: time.refine((value) => DAILY_SLOTS.includes(value)),
  couponCode: couponCode.optional(),
  requestKey: z.string().uuid().optional(),
  expectedPrice: z.number().finite().min(0).max(1_000_000).optional(),
  expectedDeposit: z.number().finite().min(0).max(1_000_000).optional(),
  expectedCancellationHours:z.number().int().min(0).max(168).optional(),
});

export const studioToday = () => formatInTimeZone(new Date(), "Africa/Cairo", "yyyy-MM-dd");

export function isFutureBookingSlot(value: string, startTime: string, now = new Date()) {
  return value+"T"+startTime > formatInTimeZone(now,"Africa/Cairo","yyyy-MM-dd'T'HH:mm");
}

export function isCapacityConflict(error: unknown) {
  if (!(error instanceof Error)) return false;
  const details = error instanceof Prisma.PrismaClientKnownRequestError ? String(error.meta?.code ?? "") : "";
  return details === "23P01" || /BookingCapacityGuard_no_overlap/.test(error.message);
}
const pendingLifetime = 2 * 60 * 60 * 1000;

export function dateRange(value: string) {
  const gte = new Date(value + "T00:00:00.000Z");
  const lt = new Date(gte.getTime() + 86_400_000);
  return { gte, lt };
}

export async function serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5000, timeout: 12000 });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2034" || attempt >= 5) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.min(250,20 * 2 ** attempt) + Math.floor(Math.random()*30)));
    }
  }
}

const dayMs = 86_400_000;

// VOCK has a single shared booking capacity, regardless of the selected set.
// Keep set-specific maintenance blocks separate from this studio-wide reservation rule.
export async function activeBookings(tx: Prisma.TransactionClient, value: string, except?: string) {
  const { gte, lt } = dateRange(value);
  const rows = await tx.booking.findMany({
    where: {
      date: { gte: new Date(gte.getTime() - 2 * dayMs), lt: new Date(lt.getTime() + 2 * dayMs) }, id: except ? { not: except } : undefined,
      OR: [
        { status: { in: ["pending_verification", "confirmed"] } },
        { status: "pending_deposit", createdAt: { gt: new Date(Date.now() - pendingLifetime) } },
      ],
    },
    select: { startTime: true, tierHours: true, date: true },
  });
  return rows.map(({ date, ...row }) => ({ ...row, dayOffset: Math.floor((date.getTime() - gte.getTime()) / dayMs) }));
}

export async function blockedDays(tx: Prisma.TransactionClient, setId: string, value: string) {
  const { gte, lt } = dateRange(value);
  const rows = await tx.blockedSlot.findMany({
    where: { date: { gte, lt: new Date(lt.getTime() + dayMs) }, OR: [{ setId }, { setId: null }] },
    select: { date: true },
  });
  return { today: rows.some((row) => row.date < lt), tomorrow: rows.some((row) => row.date >= lt) };
}

const minutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));

export function overlaps(startTime: string, hours: number, other: { startTime: string; tierHours: number; dayOffset?: number }) {
  const start = minutes(startTime);
  const otherStart = minutes(other.startTime) + (other.dayOffset ?? 0) * 1440;
  return start < otherStart + other.tierHours * 60 && otherStart < start + hours * 60;
}

// Keep raw overlap for overnight maintenance and already-held slots.
export const turnoverMinutes = 60;
export function conflictsWithTurnover(startTime: string, hours: number, other: Parameters<typeof overlaps>[2]) {
  const start = minutes(startTime);
  const otherStart = minutes(other.startTime) + (other.dayOffset ?? 0) * 1440;
  return start < otherStart + other.tierHours * 60 + turnoverMinutes &&
    otherStart < start + hours * 60 + turnoverMinutes;
}

export function stillHeld(booking: {status:string;createdAt:Date}, now=Date.now()) {
  return booking.status === "pending_verification" || booking.status === "confirmed" ||
    (booking.status === "pending_deposit" && booking.createdAt.getTime() + pendingLifetime > now);
}

export function overlapsBlockedDay(startTime: string, hours: number, blocked: { today: boolean; tomorrow: boolean }) {
  return blocked.today || (blocked.tomorrow && minutes(startTime) + hours * 60 > 1440);
}

export async function bookingConflict(
  tx: Prisma.TransactionClient, setId: string, value: string, startTime: string, hours: number, except?: string, unchangedHold = false,
) {
  if (overlapsBlockedDay(startTime, hours, await blockedDays(tx, setId, value))) {
    return "الاستوديو مقفول في اليوم ده، اختار يوم تاني";
  }
  const existing = await activeBookings(tx, value, except);
  if (existing.some((other) => overlaps(startTime, hours, other))) {
    return "الاستوديو بالكامل محجوز في الفترة دي، اختار وقت تاني";
  }
  if (!(except && unchangedHold) && existing.some(other => conflictsWithTurnover(startTime, hours, other))) {
    return "لازم نسيب ساعة تجهيز بين كل حجز والتاني في الاستوديو. اختار موعد تاني";
  }
  return null;
}

/** Single statement, consistent snapshot for the public read path. Booking writes still recheck inside the transaction. */
export async function availabilitySnapshot(setId:string,value:string,now=new Date()){
 const {gte,lt}=dateRange(value);
 const previous=new Date(gte.getTime()-2*dayMs),next=new Date(lt.getTime()+2*dayMs);
 const cutoff=new Date(now.getTime()-pendingLifetime);
 const rows=await prisma.$queryRaw<{kind:string;date:Date|null;startTime:string|null;tierHours:number|null}[]>`
 SELECT 'set'::text AS kind,NULL::timestamp AS date,NULL::text AS "startTime",NULL::integer AS "tierHours"
 FROM public."Set" WHERE id=${setId} AND "isActive"=true
 UNION ALL
 SELECT 'booking',date,"startTime","tierHours" FROM public."Booking"
 WHERE date>=${previous} AND date<${next}
 AND (status IN ('confirmed','pending_verification') OR (status='pending_deposit' AND "createdAt">${cutoff}))
 UNION ALL
 SELECT 'block',date,NULL::text,NULL::integer FROM public."BlockedSlot"
 WHERE date>=${gte} AND date<${new Date(lt.getTime()+dayMs)} AND ("setId"=${setId} OR "setId" IS NULL)
 `;
 const existing=rows.flatMap(row=>row.kind==="booking"&&row.date&&row.startTime!==null&&row.tierHours!==null?
  [{startTime:row.startTime,tierHours:row.tierHours,dayOffset:Math.floor((row.date.getTime()-gte.getTime())/dayMs)}]:[]);
 const blocks=rows.filter(row=>row.kind==="block"&&row.date!==null);
 return {active:rows.some(row=>row.kind==="set"),existing,blocked:{today:blocks.some(row=>row.date!<lt),tomorrow:blocks.some(row=>row.date!>=lt)}};
}
