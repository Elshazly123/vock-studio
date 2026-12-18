"use server";
import {recordIncident} from "./incidents";

import { memberError } from "./team-validation";
import { bookingTransitionSelect } from "./read-projections";
import { getSettings } from "./settings";

import { cookies, headers } from "next/headers";
import { adminHostAllowed } from "./admin-host";
import { prisma } from "@/lib/prisma";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { hashPassword, verifyPassword, signAccess, privateCookie, SESSION_COOKIE_NAME, SESSION_TTL } from "@/lib/auth";
import { getCurrentUser } from "@/lib/session";
import { bookingConflict, bookingFields, couponCode, dateRange, day, recordId, serializable, overlaps, isCapacityConflict, isFutureBookingSlot } from "@/lib/booking-rules";
import { auditAccount } from "@/lib/account-recovery";
import { normalizeReceipt } from "@/lib/receipt";
import { storeCatalogImage } from "@/lib/local-catalog";
import { depositFor, isHoursPackage, type DepositPolicyData } from "@/lib/types";
import {currentCancellationHours} from "./cancellation-policy";
import { getDepositPolicy, depositPolicySchema } from "@/lib/deposit-policy";
import { revalidatePath, revalidateTag } from "next/cache";
import { PUBLIC_CATALOG_TAG, PUBLIC_CONTACT_TAG, PUBLIC_HOME_MEDIA_TAG } from "./public-cache-policy";
import {queryBookingPage} from "./booking-list";
import {paymentInput,recordPaymentInTransaction,paymentTotals} from "./booking-finance";
import {editBookingInput,cancelBookingInput,editBookingInTransaction,cancelBookingInTransaction} from "./booking-management";
import { hoursRedemptionInput,redeemHoursInTransaction,restoreHours } from "./hours-wallet";
import { fromZonedTime } from "date-fns-tz";
import { activeCouponUses, couponExpiryAt, couponHoldExpired, reserveCoupon } from "@/lib/coupon-usage";

const permission = z.enum(["canBookings", "canSets", "canPricing", "canTeam", "canSettings", "canPortfolio", "canQuotations"]);
type Permission = z.infer<typeof permission>;

async function requirePermission(key: Permission) {
  const user = await getCurrentUser();
  if (!user || !user[key]) throw new Error("مش مسموحلك تعمل الإجراء ده");
  return user;
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const credentials = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72),
});
let dummyHash: Promise<string> | undefined;

export async function login(username: string, password: string) {
  const parsed = credentials.safeParse({ username, password });
  const invalid = { error: "اسم المستخدم أو كلمة السر غلط أو الحساب مقفول مؤقتًا" };
  if (!adminHostAllowed((await headers()).get("host")) || !parsed.success) return invalid;
  const memberSession = await serializable(async (tx) => {
    const member = await tx.teamMember.findUnique({
      where: { username: parsed.data.username },
      select: { id: true, passwordHash: true, lockedUntil: true, failedAttempts: true, sessionVersion: true, mustChangePassword: true },
    });
    const locked = member?.lockedUntil && member.lockedUntil > new Date();
    const hash = member?.passwordHash ?? await (dummyHash ??= hashPassword(randomBytes(32).toString("hex")));
    const ok = await verifyPassword(parsed.data.password, hash);
    if (!member || locked) return null;
    if (!ok) {
      const attempts = member.failedAttempts + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;
      await tx.teamMember.update({
        where: { id: member.id },
        data: { failedAttempts: lock ? 0 : attempts, lockedUntil: lock ? new Date(Date.now() + LOCKOUT_MS) : null },
      });
      if (lock) await auditAccount(tx, "login.locked", member.id);
      return null;
    }
    if (member.failedAttempts || member.lockedUntil) {
      await tx.teamMember.update({ where: { id: member.id }, data: { failedAttempts: 0, lockedUntil: null } });
    }
    await auditAccount(tx, "login.succeeded", member.id, member.id);
    return member;
  });
  if (!memberSession) return invalid;
  (await cookies()).set(SESSION_COOKIE_NAME, signAccess("admin", memberSession.id, SESSION_TTL, memberSession.sessionVersion), {
    ...privateCookie, path: "/", maxAge: SESSION_TTL,
  });
  return { ok: true, mustChangePassword: memberSession.mustChangePassword };
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE_NAME);
}

// ---------- الحجوزات ----------

export async function confirmBooking(bookingId: string) {
  const user=await requirePermission("canBookings");
  recordId.parse(bookingId);
  return serializable(async (tx) => {
    const booking = await tx.booking.findUnique({ where: { id: bookingId }, select: bookingTransitionSelect });
    if (!booking || !["pending_deposit", "pending_verification", "confirmed"].includes(booking.status)) {
      return { error: "الحجز غير موجود" };
    }
    if (booking.status === "confirmed") return { ok: true };
    const conflict = await bookingConflict(tx, booking.setId, booking.date.toISOString().slice(0, 10),
      booking.startTime, booking.tierHours, booking.id);
    if (conflict) return { error: conflict };
    if (couponHoldExpired(booking) && booking.couponCode) {
      const reserved = await reserveCoupon(tx,booking.couponCode,booking.price+booking.discountAmount);
      if ("error" in reserved) return {error:"مهلة الكوبون انتهت ولا يمكن إعادة استخدامه"};
      if (reserved.finalPrice !== booking.price) throw new Error("قيمة الكوبون اتغيرت، راجع الحجز");
    }
    await tx.booking.update({ where: { id: bookingId }, data: { status: "confirmed" }, select: { id: true } });
    await tx.bookingAudit.create({data:{bookingId,actorId:user.id,event:"booking.confirmed",previousStatus:booking.status}});
    return { ok: true };
  }).catch(async error=>{if(isCapacityConflict(error))return {error:"الميعاد محجوز بالفعل"};await recordIncident("booking.confirm",error);return {error:"تعذر تأكيد الحجز، راجع قسم حالة النظام"};});
}

// Preserve financial and operational history, including when called by older clients of this action.
export async function deleteBooking(bookingId: string) {
  const user=await requirePermission("canBookings");
  const id=recordId.parse(bookingId);
  return serializable(async tx=>{
    const old=await tx.booking.findUnique({where:{id},select:{id:true,status:true,date:true,startTime:true,cancellationHours:true}});
    if(!old)return {error:"الحجز غير موجود"};
    if(old.status==="cancelled")return {ok:true};
    await tx.booking.update({where:{id},data:{status:"cancelled"},select:{id:true}});
    await restoreHours(tx,old,user.id,new Date(),old.cancellationHours);
    await tx.bookingAudit.create({data:{bookingId:id,actorId:user.id,event:"booking.cancelled",previousStatus:old.status}});
    return {ok:true};
  });
}

export async function createBookingAdmin(input: z.input<typeof bookingFields>): Promise<{ok:true}|{error:string}> {
  const user=await requirePermission("canBookings");
  const parsed = bookingFields.extend({
    customerPhone: z.string().trim().min(1).max(30).regex(/^\+?[\d ()-]+$/),
  }).safeParse({
    ...input, customerEmail: input?.customerEmail || "no-email@vockstudio.com",
  });
  if (!parsed.success) return {error:"راجع بيانات العميل والتاريخ ووقت الحجز والمدة"};
  const {date,...data}=parsed.data;
  return serializable(async (tx) => {
    const tier = await tx.pricingTier.findUnique({
      where: { categoryId_hours: { categoryId: data.categoryId, hours: data.tierHours } }, select: { price: true, category: { select: { key: true, isActive:true } } },
    });
    if (!tier?.category.isActive || isHoursPackage(tier.category.key,data.tierHours) || !await tx.set.findFirst({where:{id:data.setId,isActive:true},select:{id:true}})) return {error:"الباقة أو اللوكيشن غير متاح"};
    const conflict = await bookingConflict(tx, data.setId, date, data.startTime, data.tierHours);
    if (conflict) return {error:conflict};
    const booking=await tx.booking.create({
      data: {
        ...data, date: dateRange(date).gte, price: tier.price,
        depositAmount: depositFor(tier.price,tier.category.key,await getDepositPolicy(tx)), cancellationHours:await currentCancellationHours(tx),status: "confirmed",
      },select:{id:true},
    });
    await tx.bookingAudit.create({data:{bookingId:booking.id,actorId:user.id,event:"booking.created_manual"}});
    return {ok:true} as const;
  }).catch(async error=>{
    if(isCapacityConflict(error))return {error:"الموعد غير متاح، اختار موعد تاني"};
    await recordIncident("booking.manual",error);return {error:"تعذر حفظ الحجز، راجع حالة النظام"};
  });
}

export async function issueBookingRecovery(bookingId: string) {
  await requirePermission("canBookings");
  const id = recordId.parse(bookingId);
  if (!await prisma.booking.findUnique({ where: { id: recordId.parse(id) }, select: { id: true } })) return null;
  return signAccess("booking-recovery", id, 60 * 60);
}

// ---------- إدارة المواعيد المقفولة ----------


export async function addBlockedSlot(input: { date: string; setId: string | null; reason?: string }) {
  await requirePermission("canBookings");
  const {gte,lt}=dateRange(day.parse(input.date));
  const setId=recordId.nullable().parse(input.setId);
  const reason=z.string().max(500).optional().parse(input.reason);
  return serializable(async tx=>{
    if(setId&&!await tx.set.findUnique({where:{id:setId},select:{id:true}}))return {error:"اللوكيشن غير موجود"};
    const rows=await tx.booking.findMany({where:{
      date:{gte:new Date(gte.getTime()-86400000),lt},
      ...(setId?{setId}:{}),
      OR:[{status:{in:["confirmed","pending_verification"]}},{status:"pending_deposit",createdAt:{gte:new Date(Date.now()-7200000)}}]
    },select:{date:true,startTime:true,tierHours:true}});
    if(rows.some(row=>overlaps("00:00",24,{startTime:row.startTime,tierHours:row.tierHours,dayOffset:Math.floor((row.date.getTime()-gte.getTime())/86400000)})))return {error:"اليوم فيه حجز قائم. راجع الحجز قبل قفل اليوم."};
    if(await tx.blockedSlot.findFirst({where:{date:{gte,lt},setId},select:{id:true}}))return {error:"اليوم مقفول بالفعل"};
    await tx.blockedSlot.create({data:{date:gte,setId,reason}});
    return {ok:true};
  });
}

export async function removeBlockedSlot(id: string) {
  await requirePermission("canBookings");
  await prisma.blockedSlot.delete({ where: { id: recordId.parse(id) } });
}

// ---------- السيتات والصور ----------


export async function addSet() {
  await requirePermission("canSets");
  const created = await prisma.set.create({
    data: {
      slug: "set-" + Date.now(),
      name: "سيت جديد",
      tag: "بدون تصنيف",
      description: "اكتب وصف السيت هنا.",
      amenities: "[]",
      images: "[]",
    },
    select: { id: true },
  });
  revalidateTag(PUBLIC_CATALOG_TAG);
  return created.id;
}

export async function updateSet(
  id: string,
  fields: { name?: string; tag?: string; description?: string; isActive?: boolean; nameEn?: string; tagEn?: string; descriptionEn?: string }
) {
  await requirePermission("canSets");
  const label = z.string().max(200);
  const description = z.string().max(4000);
  const data = z.object({
    name: label, tag: label, description, isActive: z.boolean(), nameEn: label, tagEn: label, descriptionEn: description,
  }).partial().strict().parse(fields);
  await prisma.set.update({ where: { id: recordId.parse(id) }, data, select: { id: true } });
  revalidateTag(PUBLIC_CATALOG_TAG);
}

export async function deleteSet(id: string) {
  await requirePermission("canSets");
  let mode: "deleted" | "archived";
  try {
    await prisma.set.delete({ where: { id: recordId.parse(id) }, select: { id: true } });
    mode = "deleted";
  } catch {
    // فيه حجوزات مرتبطة بالسيت ده، فمينفعش يتمسح نهائي (عشان محتفظين بسجل
    // الحجوزات القديمة). بدل كده بنخفيه من الموقع بس (isActive: false).
    await prisma.set.update({ where: { id: recordId.parse(id) }, data: { isActive: false }, select: { id: true } });
    mode = "archived";
  }
  revalidateTag(PUBLIC_CATALOG_TAG);
  return { mode };
}

// Catalog images retain the current storage adapter. Normalize before the transaction;
 // serialize concurrent appends, and return only the identifier rather than all images.
export async function addSetImage(setId: string, dataUrl: string) {
  await requirePermission("canSets");
  const id = recordId.parse(setId);
  const image = await normalizeReceipt(dataUrl);
  if (!image) throw new Error("صورة غير صالحة");
  const stored = await storeCatalogImage(image);
  await serializable(async tx => {
    const set = await tx.set.findUnique({ where: { id }, select: { images: true } });
    if (!set) throw new Error("السيت مش موجود");
    const images = JSON.parse(set.images) as string[];
    images.push(stored);
    await tx.set.update({ where: { id }, data: { images: JSON.stringify(images) }, select: { id: true } });
  });
  revalidateTag(PUBLIC_CATALOG_TAG);
}

export async function removeSetImage(setId: string, index: number, expectedImage: string) {
  await requirePermission("canSets");
  const id = recordId.parse(setId);
  const set = await prisma.set.findUnique({ where: { id }, select: { images: true } });
  if (!set) throw new Error("السيت مش موجود");
  const images = JSON.parse(set.images) as string[];
  if (!Number.isInteger(index) || index < 0 || index >= images.length) return;
  if (typeof expectedImage !== "string" || images[index] !== expectedImage) throw new Error("الصور اتغيرت، حدّث الصفحة وحاول تاني");
  images.splice(index, 1);
  // Do not retry an index-based deletion against a changed array.
  // A conflicting write must be refreshed by the caller, not silently overwritten.
  const result = await prisma.set.updateMany({ where: { id, images: set.images }, data: { images: JSON.stringify(images) } });
  if (result.count !== 1) throw new Error("الصور اتغيرت، حدّث الصفحة وحاول تاني");
  revalidateTag(PUBLIC_CATALOG_TAG);
}

// ---------- الأسعار ----------


const money = z.number().finite().min(0).max(1_000_000);

export async function updateTier(tierId: string, price: number, original: number) {
  await requirePermission("canPricing");
  await prisma.pricingTier.update({ where: { id: recordId.parse(tierId) }, data: { price: money.parse(price), original: money.parse(original) } });
}

export async function addCategory(input: { label: string; includes: string[] }) {
  await requirePermission("canPricing");
  input = z.object({ label: z.string().trim().min(1).max(150), includes: z.array(z.string().max(200)).max(50) }).parse(input);
  const key = input.label
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/(^-|-$)/g, "") || "category-" + Date.now();

  const count = await prisma.pricingCategory.count();

  return prisma.pricingCategory.create({
    data: {
      key: key + "-" + Date.now().toString().slice(-5),
      label: input.label,
      includes: JSON.stringify(input.includes),
      sortOrder: count + 1,
    },
  });
}

export async function deleteCategory(id: string) {
  await requirePermission("canPricing");
  try {
    await prisma.pricingCategory.delete({ where: { id: recordId.parse(id) } });
    return { mode: "deleted" as const };
  } catch {
    // فيه حجوزات مرتبطة بالفئة دي، فبنخفيها بدل ما نمسحها نهائي
    await prisma.pricingCategory.update({ where: { id: recordId.parse(id) }, data: { isActive: false } });
    return { mode: "archived" as const };
  }
}

export async function setCategoryActive(id: string, isActive: boolean) {
  await requirePermission("canPricing");
  await prisma.pricingCategory.update({ where: { id: recordId.parse(id) }, data: { isActive: z.boolean().parse(isActive) } });
}

export async function addTier(categoryId: string, hours: number, price: number, original: number) {
  await requirePermission("canPricing");
  await prisma.pricingTier.create({ data: { categoryId: recordId.parse(categoryId), hours: z.number().int().min(1).max(24).parse(hours), price: money.parse(price), original: money.parse(original) } });
}

export async function deleteTier(tierId: string) {
  await requirePermission("canPricing");
  await prisma.pricingTier.delete({ where: { id: recordId.parse(tierId) } });
}

// ---------- الكوبونات ----------

export async function getCoupons() {
  await requirePermission("canPricing");
  const rows = await prisma.coupon.findMany({
    orderBy: { createdAt: "desc" }, select: { id: true, code: true, type: true, value: true, isActive: true, usageLimit: true },
  });
  return Promise.all(rows.map(async row=>({...row,usedCount:await activeCouponUses(prisma,row.code)})));
}

export async function addCoupon(input: {
  code: string;
  type: "percent" | "fixed";
  value: number;
  usageLimit: number | null;
  expiresAt: string | null;
}) {
  await requirePermission("canPricing");
  const { expiresAt, ...data } = z.object({
    code: couponCode, type: z.enum(["fixed", "percent"]), value: money,
    usageLimit: z.number().int().positive().max(1_000_000).nullable(), expiresAt: day.nullable(),
  }).refine((row) => row.type !== "percent" || row.value <= 100).parse(input);
  await prisma.coupon.create({ data: { ...data, expiresAt: expiresAt ? couponExpiryAt(expiresAt) : null } });
}

export async function toggleCoupon(id: string, isActive: boolean) {
  await requirePermission("canPricing");
  await prisma.coupon.update({ where: { id: recordId.parse(id) }, data: { isActive: z.boolean().parse(isActive) } });
}

export async function deleteCoupon(id: string) {
  await requirePermission("canPricing");
  await prisma.coupon.update({ where: { id: recordId.parse(id) },data:{isActive:false} });
}

// ---------- قايمة الانتظار ----------

export async function getWaitlist() {
  await requirePermission("canBookings");
  const entries = await prisma.waitlistEntry.findMany({
    orderBy: { date: "asc" },
    select: { id: true, setId: true, date: true, customerName: true, customerPhone: true },
  });
  return entries.map((entry) => ({ ...entry, date: entry.date.toISOString().slice(0, 10) }));
}

export async function removeWaitlistEntry(id: string) {
  await requirePermission("canBookings");
  await prisma.waitlistEntry.delete({ where: { id: recordId.parse(id) } });
}

// ---------- إحصائيات ----------

export async function getStats() {
  await requirePermission("canBookings");

  // Aggregate in PostgreSQL, never pull receipt images or customer details for statistics.
  const where={status:"confirmed"};
  const [totals,sets,categories,walletSales,discounts]=await Promise.all([
    prisma.booking.aggregate({where,_sum:{price:true},_count:{_all:true}}),
    prisma.booking.groupBy({by:["setId"],where,_count:{setId:true},orderBy:{_count:{setId:"desc"}},take:1}),
    prisma.booking.groupBy({by:["categoryId"],where,_count:{categoryId:true},orderBy:{_count:{categoryId:"desc"}},take:1}),
    prisma.hoursWallet.aggregate({_sum:{paidAmount:true}}),
    prisma.booking.aggregate({where,_sum:{discountAmount:true}})
  ]);
  const [set,category]=await Promise.all([
    sets[0]?prisma.set.findUnique({where:{id:sets[0].setId},select:{name:true}}):null,
    categories[0]?prisma.pricingCategory.findUnique({where:{id:categories[0].categoryId},select:{label:true}}):null
  ]);
  return {totalRevenue:totals._sum.price??0,walletSales:walletSales._sum.paidAmount??0,confirmedDiscounts:discounts._sum.discountAmount??0,totalBookings:totals._count._all,topSetName:set?.name??"—",topSetCount:sets[0]?._count.setId??0,topCategoryName:category?.label??"—",topCategoryCount:categories[0]?._count.categoryId??0};
}

// ---------- بوستات انستجرام مختارة ----------

const httpsUrl = z.string().max(2048).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
});

export async function updateInstagramPosts(posts: string[]) {
  await requirePermission("canSettings");
  posts = z.array(httpsUrl.refine((url) => /^https:\/\/(?:www\.)?instagram\.com\//i.test(url))).max(30).parse(posts);
  await prisma.siteSettings.upsert({
    where: { id: "main" },
    update: { instagramPosts: JSON.stringify(posts) },
    create: { id: "main", instagramPosts: JSON.stringify(posts) },
    select: { id: true },
  });
  revalidateTag(PUBLIC_HOME_MEDIA_TAG);
  revalidateTag(PUBLIC_CONTACT_TAG);
}

// ---------- وسائط الهيرو (صور/فيديو الصفحة الرئيسية) ----------

export async function updateHeroImages(images: string[]) {
  await requirePermission("canSettings");
  const existing = await prisma.siteSettings.findUnique({ where: { id: "main" }, select: { heroImages: true } });
  const previous: string[] = JSON.parse(existing?.heroImages ?? "[]");
  const submitted = z.array(z.string().max(700_000)).max(20).parse(images);
  images = await Promise.all(submitted.map(async (value) => {
    if (previous.includes(value)) return value;
    const image = await normalizeReceipt(value);
    if (!image) throw new Error("صورة غير صالحة");
    return storeCatalogImage(image);
  }));
  await prisma.siteSettings.upsert({
    where: { id: "main" },
    update: { heroImages: JSON.stringify(images) },
    create: { id: "main", heroImages: JSON.stringify(images) },
    select: { id: true },
  });
  revalidateTag(PUBLIC_HOME_MEDIA_TAG);
  revalidateTag(PUBLIC_CONTACT_TAG);
}

export async function updateHeroVideo(url: string | null) {
  await requirePermission("canSettings");
  url = httpsUrl.nullable().parse(url);
  await prisma.siteSettings.upsert({
    where: { id: "main" },
    update: { heroVideoUrl: url },
    create: { id: "main", heroVideoUrl: url },
    select: { id: true },
  });
  revalidateTag(PUBLIC_HOME_MEDIA_TAG);
  revalidateTag(PUBLIC_CONTACT_TAG);
}

// ---------- إعدادات الموقع العامة ----------

// Fetch media/settings only when an authorized administrator opens the settings tab.
export async function loadAdminSettings() {
  await requirePermission("canSettings");
  return getSettings();
}


export async function updateSettings(data: {
  whatsappNumber: string;
  address: string;
  transferNumber: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
}) {
  await requirePermission("canSettings");
  data = z.object({
    whatsappNumber: z.string().trim().regex(/^(?:\+?\d{8,16})?$/), transferNumber: z.string().trim().min(1).max(100),
    address: z.string().trim().min(1).max(500), instagramUrl: httpsUrl.nullable(),
    facebookUrl: httpsUrl.nullable(), tiktokUrl: httpsUrl.nullable(),
  }).strict().parse(data);
  await prisma.siteSettings.upsert({
    where: { id: "main" },
    update: data,
    create: { id: "main", ...data },
    select: { id: true },
  });
  revalidateTag(PUBLIC_CONTACT_TAG);
  revalidateTag(PUBLIC_HOME_MEDIA_TAG);
}

// ---------- الفريق ----------


export async function addTeamMember(input: {
  name: string;
  username: string;
  password: string;
  canBookings: boolean;
  canSets: boolean;
  canPricing: boolean;
  canTeam: boolean;
  canSettings: boolean;
  canPortfolio: boolean;
  canQuotations: boolean;
}): Promise<{ok:true}|{error:string}> {
  const actor = await getCurrentUser();
  if (!actor?.canTeam) return {error:"راجع صلاحية إدارة الفريق أو سجّل الدخول من جديد"};
  const parsed = z.object({
    name:z.string(), username:z.string(), password:z.string(),
    canBookings: z.boolean(), canSets: z.boolean(), canPricing: z.boolean(), canTeam: z.boolean(),
    canSettings: z.boolean(), canPortfolio: z.boolean().default(false), canQuotations: z.boolean().default(false),
  }).strict().safeParse(input);
  if (!parsed.success) return {error:"راجع بيانات العضو والصلاحيات"};
  const error = memberError(parsed.data);
  if (error) return {error};
  const {password,name,username,...grants} = parsed.data;
  if (!actor.isOwner && permission.options.some(key => grants[key] && !actor[key])) {
    return {error:"مش مسموحلك تمنح صلاحية مش عندك"};
  }
  try {
    await prisma.teamMember.create({
      data:{ ...grants, name:name.trim(), username:username.trim(), passwordHash:await hashPassword(password) },
      select:{id:true},
    });
    return {ok:true} as const;
  } catch (cause) {
    if (cause && typeof cause==="object" && "code" in cause && cause.code==="P2002") {
      return {error:"اسم المستخدم ده موجود بالفعل. اختار اسم تاني"};
    }
    console.error("team.create failed");
    return {error:"تعذر حفظ الحساب. راجع قائمة الفريق قبل إعادة المحاولة"};
  }
}

export async function removeTeamMember(id: string) {
  const actor = await requirePermission("canTeam");
  const member = await prisma.teamMember.findUnique({ where: { id: recordId.parse(id) } });
  if (!member || member.isOwner || member.id === actor.id ||
      (!actor.isOwner && permission.options.some((key) => member[key] && !actor[key]))) {
    throw new Error("مش مسموحلك تعدل الحساب ده");
  }
  await prisma.teamMember.delete({ where: { id: recordId.parse(id) } });
}

export async function toggleTeamPermission(
  id: string,
  key: "canBookings" | "canSets" | "canPricing" | "canTeam" | "canSettings" | "canPortfolio" | "canQuotations",
  value: boolean
) {
  const actor = await requirePermission("canTeam");
  const field = permission.parse(key);
  const allowed = z.boolean().parse(value);
  const member = await prisma.teamMember.findUnique({ where: { id: recordId.parse(id) } });
  if (!member || member.isOwner || member.id === actor.id ||
      (!actor.isOwner && (!actor[field] || permission.options.some((item) => member[item] && !actor[item])))) {
    throw new Error("مش مسموحلك تعدل الحساب ده");
  }
  await prisma.teamMember.update({ where: { id: member.id }, data: { [field]: allowed } });
}

export async function updateDepositPolicy(input: DepositPolicyData): Promise<{ok:true;policy:DepositPolicyData}|{error:string}> {
  const user=await getCurrentUser();
  if (!user || !(user.isOwner || user.canPricing)) return {error:"مش مسموحلك تعدل سياسة العربون"};
  const parsed=depositPolicySchema.safeParse(input);
  if(!parsed.success) return {error:"راجع النسب والحدود: النسب من 1 إلى 100، ونسبة اللوكيشن لا تقل عن العامة، والمبالغ غير سالبة."};
  const data=parsed.data;
  await serializable(async tx=>{
    await tx.depositPolicy.upsert({where:{id:"main"},create:{id:"main",...data},update:data});
    await tx.accountAudit.create({data:{event:"pricing.deposit_policy_updated",actorId:user.id},select:{id:true}});
  });
  revalidatePath("/pricing"); revalidatePath("/sets/[slug]","page"); revalidatePath("/book/[setSlug]","page"); revalidatePath("/admin");
  return {ok:true,policy:data};
}

export async function loadHoursWallets(search:string=""){
 await requirePermission("canBookings");
 const q=z.string().trim().max(100).parse(search);
 const rows=await prisma.hoursWallet.findMany({where:q?{OR:[{customerName:{contains:q,mode:"insensitive"}},{customerPhone:{contains:q}}]}:{},orderBy:{createdAt:"desc"},take:50,include:{entries:{orderBy:{createdAt:"desc"},take:10,select:{id:true,kind:true,hours:true,bookingId:true,createdAt:true}}}});
 return rows.map(w=>({...w,expiresAt:w.expiresAt.toISOString(),createdAt:w.createdAt.toISOString(),entries:w.entries.map(e=>({...e,createdAt:e.createdAt.toISOString()}))}));
}
export async function purchaseHoursWallet(input:{customerName:string;customerPhone:string;customerEmail:string;hours:number;expires:string;paymentConfirmed:boolean;purchaseKey:string}){
 const user=await requirePermission("canPricing");
 const parsed=z.object({customerName:z.string().trim().min(2).max(150),customerPhone:z.string().regex(/^01[0125][0-9]{8}$/),customerEmail:z.string().trim().email().max(254),hours:z.number().int().min(20).max(1000),expires:day,paymentConfirmed:z.literal(true),purchaseKey:z.string().uuid()}).parse(input);
 const expiresAt=fromZonedTime(parsed.expires+"T23:59:59.999","Africa/Cairo");
 if(expiresAt<=new Date())return {error:"اختار تاريخ صلاحية مستقبلي"};
 return serializable(async tx=>{
  const old=await tx.hoursWallet.findUnique({where:{id:parsed.purchaseKey}});
  if(old)return old.customerName===parsed.customerName&&old.customerPhone===parsed.customerPhone&&old.customerEmail===parsed.customerEmail&&old.totalHours===parsed.hours&&old.expiresAt.getTime()===expiresAt.getTime()?{ok:true}:{error:"طلب الشراء اتغير"};
  const tier=await tx.pricingTier.findFirst({where:{hours:parsed.hours,category:{key:"location",isActive:true}},select:{price:true}});
  if(!tier||tier.price<=0)return {error:"الباقة غير متاحة"};
  const wallet=await tx.hoursWallet.create({data:{id:parsed.purchaseKey,customerName:parsed.customerName,customerPhone:parsed.customerPhone,customerEmail:parsed.customerEmail,totalHours:parsed.hours,remainingHours:parsed.hours,paidAmount:tier.price,expiresAt,createdBy:user.id}});
  await tx.hoursEntry.create({data:{walletId:wallet.id,kind:"purchase",hours:parsed.hours,actorId:user.id}});
  return {ok:true};
 });
}
export async function redeemHoursWallet(input:{walletId:string;setId:string;date:string;startTime:string;hours:number}):Promise<{ok?:boolean;error?:string;bookingId?:string}>{
 const user=await requirePermission("canBookings");
 const parsed=hoursRedemptionInput.safeParse(input);
 if(!parsed.success){
  const field=parsed.error.issues[0]?.path[0];
  return {error:field==="startTime"?"اختار وقتًا صحيحًا بصيغة الساعة والدقيقة":field==="date"?"اختار تاريخًا صحيحًا":field==="hours"?"مدة الجلسة لازم تكون من ساعة إلى 12 ساعة":"اختار رصيدًا ولوكيشن صالحين"};
 }
 try{return await serializable(tx=>redeemHoursInTransaction(tx,parsed.data,user.id));}
 catch(e){if(isCapacityConflict(e))return {error:"الميعاد محجوز"};await recordIncident("booking.wallet",e);return {error:"تعذر حفظ الحجز. لم يتم خصم أي ساعات؛ حاول مرة أخرى."};}
}

export async function loadBookingPage(page:number,search:string,status:string){
 await requirePermission("canBookings");
 const parsed=z.object({page:z.number().int().min(1).max(10000),search:z.string().trim().max(100),status:z.enum(["","confirmed","pending_deposit","pending_verification","cancelled"])}).parse({page,search,status});
 return queryBookingPage(parsed.page,parsed.search,parsed.status);
}

export async function getBookingManagement(id:string){
 const user=await requirePermission("canBookings");recordId.parse(id);
 const b=await prisma.booking.findUnique({where:{id},select:{id:true,setId:true,date:true,startTime:true,tierHours:true,status:true,updatedAt:true,price:true,discountAmount:true,depositAmount:true,categoryId:true,cancellationHours:true}});
 if(!b)return null;
 const [entry,history]=await Promise.all([prisma.hoursEntry.findFirst({where:{bookingId:id,kind:"redeem"},select:{wallet:{select:{remainingHours:true,totalHours:true,expiresAt:true}}}}),prisma.bookingAudit.findMany({where:{bookingId:id},orderBy:{createdAt:"desc"},take:30,select:{id:true,event:true,actorId:true,details:true,createdAt:true}})]);
 const [totals,tiers,payments]=await Promise.all([paymentTotals(prisma,id),prisma.pricingTier.findMany({where:{categoryId:b.categoryId,category:{isActive:true}},select:{hours:true,price:true,category:{select:{key:true}}},orderBy:{hours:"asc"}}),user.isOwner?prisma.bookingPayment.findMany({where:{bookingId:id},orderBy:{createdAt:"desc"},take:30,select:{id:true,kind:true,amountCents:true,method:true,reason:true,createdAt:true}}):[]]);
 return {...b,totals,tiers:tiers.filter(t=>!isHoursPackage(t.category.key,t.hours)).map(({hours,price})=>({hours,price})),payments:payments.map(p=>({...p,createdAt:p.createdAt.toISOString()})),date:b.date.toISOString().slice(0,10),updatedAt:b.updatedAt.toISOString(),wallet:entry?{...entry.wallet,expiresAt:entry.wallet.expiresAt.toISOString()}:null,cutoff:b.cancellationHours,isOwner:user.isOwner,history:history.map(h=>({...h,details:!user.isOwner&&["booking.payment_recorded","booking.refund_recorded"].includes(h.event)?null:h.details,createdAt:h.createdAt.toISOString()}))};
}
export async function editBooking(input:unknown){
 const user=await requirePermission("canBookings");const v=editBookingInput.safeParse(input);if(!v.success)return {error:"راجع الموعد والمدة واكتب سبب التعديل"};
 try{return await serializable(tx=>editBookingInTransaction(tx,v.data,user));}catch(e){if(isCapacityConflict(e))return {error:"الموعد الجديد محجوز، الحجز القديم كما هو"};await recordIncident("booking.edit",e);return {error:"تعذر التعديل، الحجز والرصيد كما هما"};}
}
export async function cancelManagedBooking(input:unknown){
 const user=await requirePermission("canBookings");const v=cancelBookingInput.safeParse(input);if(!v.success)return {error:"اكتب سبب الإلغاء"};
 try{return await serializable(tx=>cancelBookingInTransaction(tx,v.data,user));}catch(e){await recordIncident("booking.cancel",e);return {error:"تعذر الإلغاء، الحجز والرصيد كما هما"};}
}
export async function getCancellationPolicy(){
 const user=await getCurrentUser();if(!user?.isOwner)throw new Error("Not authorized");return (await prisma.depositPolicy.findUniqueOrThrow({where:{id:"main"},select:{cancellationHours:true}})).cancellationHours;
}
export async function saveCancellationPolicy(value:number){
 const user=await getCurrentUser();if(!user?.isOwner)return {error:"صاحب الحساب فقط يقدر يغير السياسة"};
 const p=z.number().int().min(0).max(168).safeParse(value);if(!p.success)return {error:"ادخل عدد ساعات من صفر إلى 168"};
 await serializable(async tx=>{await tx.depositPolicy.update({where:{id:"main"},data:{cancellationHours:p.data}});await tx.accountAudit.create({data:{actorId:user.id,event:"booking.cancellation_policy_updated"}});});
 revalidatePath("/book/[setSlug]","page");
 return {ok:true};
}

export async function recordBookingPayment(input:unknown){
 const user=await requirePermission("canBookings");
 if(!user.isOwner)return {error:"صاحب الحساب فقط"};
 const parsed=paymentInput.safeParse(input);if(!parsed.success)return {error:"راجع المبلغ والسبب وتأكيد العملية"};
 try{return await serializable(tx=>recordPaymentInTransaction(tx,parsed.data,user));}catch(e){await recordIncident("booking.payment",e);return {error:"تعذر تسجيل العملية. راجع السجل قبل إعادة المحاولة"};}
}

export async function studioAgenda(start:string,phone="",span=7){
 await requirePermission("canBookings");
 const gte=dateRange(day.parse(start)).gte;
 z.number().int().min(1).max(31).parse(span);
 const lt=new Date(gte.getTime()+span*86400000);
 if(phone&&!/^[+0-9 ()-]{1,30}$/.test(phone))throw Error("Invalid customer phone");
 const rows=await prisma.booking.findMany({
  where:phone?{customerPhone:phone}:{date:{gte,lt},status:{not:"cancelled"}},
  orderBy:[{date:phone?"desc":"asc"},{startTime:"asc"},{id:"asc"}],
  take:301,select:{id:true,date:true,startTime:true,tierHours:true,status:true,customerName:true,customerPhone:true,price:true,set:{select:{name:true}},category:{select:{label:true}},financialEntries:{select:{kind:true,amountCents:true}}}
 });
 return {truncated:rows.length>300,rows:rows.slice(0,300).map(({financialEntries,date,price,...r})=>{
  const net=financialEntries.reduce((sum,p)=>sum+(p.kind==="payment"?p.amountCents:p.kind==="refund"?-p.amountCents:0),0);
  return {...r,date:date.toISOString().slice(0,10),net:net/100,price,due:Math.max(0,Math.round(price*100)-net)/100};
 })};
}
