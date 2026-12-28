"use server";
import {bookingTimeline,bookingMessageKinds} from "./whatsapp-operations";
import {enqueueConfirmation,processConfirmationJob} from "./whatsapp-queue";
import {consentFields} from "./whatsapp-manager-policy";
import {egyptPhone} from "./whatsapp-policy";
import {after} from "next/server";
import {confirmBookingInTransaction} from "./booking-transitions";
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
import { getCurrentUser, getAccountSession } from "@/lib/session";
import { canAlterTeamMember, canGrantTeamPermissions, TEAM_PERMISSION_KEYS } from "./team-permissions";
import { teamSelect } from "./auth";
import type { Prisma } from "@prisma/client";
import { bookingConflict, bookingFields, couponCode, dateRange, day, recordId, serializable, overlaps, isCapacityConflict, isFutureBookingSlot, bookingRequestState, activeBookings, scheduleReason, time } from "@/lib/booking-rules";
import { auditAccount, takeRecoveryLimit } from "@/lib/account-recovery";
import { admitLogin, trustedLoginNetwork } from "./login-limits";
import { normalizeReceipt } from "@/lib/receipt";
import { storeCatalogImage } from "@/lib/local-catalog";
import { depositFor, isHoursPackage, type DepositPolicyData } from "@/lib/types";
import {currentCancellationHours} from "./cancellation-policy";
import { getDepositPolicy, depositPolicySchema } from "@/lib/deposit-policy";
import { revalidatePath, revalidateTag } from "next/cache";
import { PUBLIC_CATALOG_TAG, PUBLIC_CONTACT_TAG, PUBLIC_HOME_MEDIA_TAG, PUBLIC_HOME_PRICING_TAG } from "./public-cache-policy";
import {bookingArchiveInput,setBookingArchiveInTransaction} from "./booking-archive";
import {resolveReelPackageBooking} from "./reel-package-booking";
import {readBookingStatistics} from "./booking-statistics";
import {queryBookingPage} from "./booking-list";
import {paymentInput,recordPaymentInTransaction,paymentTotals} from "./booking-finance";
import {editBookingInput,cancelBookingInput,editBookingInTransaction,cancelBookingInTransaction} from "./booking-management";
import { hoursRedemptionInput,redeemHoursInTransaction,restoreHours } from "./hours-wallet";
import { fromZonedTime } from "date-fns-tz";
import { activeCouponUses, couponExpiryAt, couponHoldExpired, reserveCoupon } from "@/lib/coupon-usage";

async function scheduleWhatsApp(bookingId:string){
 try{after(()=>processConfirmationJob(bookingId).then(()=>undefined));}catch(error){await recordIncident("whatsapp.confirmation",error).catch(()=>undefined);}
}

const permission = z.enum(TEAM_PERMISSION_KEYS);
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
  const request = await headers();
  if (!adminHostAllowed(request.get("host")) || !parsed.success) return invalid;
  // Rate-limit before bcrypt and before opening a password transaction.
  // A storage failure never falls back to unlimited login attempts.
  try {
    const network = trustedLoginNetwork(request.get("x-vercel-forwarded-for"), process.env.VERCEL === "1");
    if (!await admitLogin(parsed.data.username, network, takeRecoveryLimit)) return invalid;
  } catch (error) {
    await recordIncident("account.login",error);
    return invalid;
  }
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

export async function confirmBooking(bookingId: string,whatsappConsent=false,expectedConsentPhone?:string) {
  const user=await requirePermission("canBookings");
  recordId.parse(bookingId);
  const result=await serializable(tx => confirmBookingInTransaction(tx,bookingId,user.id,whatsappConsent===true,expectedConsentPhone)).catch(async error=>{if(isCapacityConflict(error))return {error:"الميعاد محجوز بالفعل"};await recordIncident("booking.confirm",error);return {error:"تعذر تأكيد الحجز، راجع قسم حالة النظام"};});
  if("whatsapp" in result&&result.whatsapp==="queued")await scheduleWhatsApp(bookingId);
  return result;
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

export async function createBookingAdmin(input: z.input<typeof bookingFields>&{whatsappConsent?:boolean;reelPackage?:{id:string;expectedPrice:number;expectedCount:number}}): Promise<{ok:true;whatsapp?:string}|{error:string}> {
  const user=await requirePermission("canBookings");
  const parsed = bookingFields.extend({
    whatsappConsent:z.boolean().optional(),
    customerPhone: z.string().trim().min(1).max(30).regex(/^\+?[\d ()-]+$/),
    reelPackage:z.object({id:recordId,expectedPrice:z.number().finite().positive().max(1000000),expectedCount:z.number().int().min(1).max(1000)}).optional(),
  }).safeParse({
    ...input, customerEmail: input?.customerEmail || "no-email@vockstudio.com",
  });
  if (!parsed.success) return {error:"راجع بيانات العميل والتاريخ ووقت الحجز والمدة"};
  const {date,reelPackage,whatsappConsent,...data}=parsed.data;
  const result=await serializable(async (tx) => {
    const preset=reelPackage?await resolveReelPackageBooking(tx,{...reelPackage,categoryId:data.categoryId,hours:data.tierHours}):null;
    if(preset&&"error" in preset)return {error:preset.error??"الباقة غير متاحة"};
    const tier = preset?{price:preset.price,category:{key:"reels",isActive:true}}:await tx.pricingTier.findUnique({
      where: { categoryId_hours: { categoryId: data.categoryId, hours: data.tierHours } }, select: { price: true, category: { select: { key: true, isActive:true } } },
    });
    if (!tier?.category.isActive || isHoursPackage(tier.category.key,data.tierHours) || !await tx.set.findFirst({where:{id:data.setId,isActive:true},select:{id:true}})) return {error:"الباقة أو اللوكيشن غير متاح"};
    const conflict = await bookingConflict(tx, data.setId, date, data.startTime, data.tierHours);
    if (conflict) return {error:conflict};
    const booking=await tx.booking.create({
      data: {
        ...data,...consentFields(whatsappConsent===true,data.customerPhone,"staff_verified"),...(preset?.snapshot??{}), date: dateRange(date).gte, price: tier.price,
        depositAmount: depositFor(tier.price,tier.category.key,await getDepositPolicy(tx)), cancellationHours:await currentCancellationHours(tx),status: "confirmed",
      },select:{id:true},
    });
    await tx.bookingAudit.create({data:{bookingId:booking.id,actorId:user.id,event:"booking.created_manual",...(preset?{details:{reelPackageId:reelPackage!.id,reelCount:preset.snapshot.reelCount,packageName:preset.snapshot.reelPackageName,price:preset.price}}:{})}});
    const whatsapp=await enqueueConfirmation(tx,booking.id,user.id);
    return {ok:true,bookingId:booking.id,whatsapp} as const;
  }).catch(async error=>{
    if(isCapacityConflict(error))return {error:"الموعد غير متاح، اختار موعد تاني"};
    await recordIncident("booking.manual",error);return {error:"تعذر حفظ الحجز، راجع حالة النظام"};
  });
  if("bookingId" in result&&result.bookingId){const id=result.bookingId;if(result.whatsapp==="queued")await scheduleWhatsApp(id);return {ok:true,whatsapp:result.whatsapp};}
  return result as {error:string};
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
  } catch(error) {
    if((error as {code?:string})?.code!=="P2003")throw error;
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

function invalidatePublicPricing() {
  revalidateTag(PUBLIC_HOME_PRICING_TAG);
  revalidatePath("/");
  revalidatePath("/pricing");
}

export async function updateTier(tierId: string, price: number, original: number) {
  await requirePermission("canPricing");
  await prisma.pricingTier.update({ where: { id: recordId.parse(tierId) }, data: { price: money.parse(price), original: money.parse(original) } });
  invalidatePublicPricing();
}

export async function addCategory(input: { label: string; includes: string[] }) {
  await requirePermission("canPricing");
  input = z.object({ label: z.string().trim().min(1).max(150), includes: z.array(z.string().max(200)).max(50) }).parse(input);
  const key = input.label
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/(^-|-$)/g, "") || "category-" + Date.now();

  const count = await prisma.pricingCategory.count();

  const category = await prisma.pricingCategory.create({
    data: {
      key: key + "-" + Date.now().toString().slice(-5),
      label: input.label,
      includes: JSON.stringify(input.includes),
      sortOrder: count + 1,
    },
  });
  invalidatePublicPricing();
  return category;
}

export async function deleteCategory(id: string) {
  await requirePermission("canPricing");
  let mode: "deleted" | "archived";
  try {
    await prisma.pricingCategory.delete({ where: { id: recordId.parse(id) } });
    mode = "deleted";
  } catch (error) {
    if ((error as {code?:string})?.code !== "P2003") throw error;
    // فيه حجوزات مرتبطة بالفئة دي، فبنخفيها بدل ما نمسحها نهائي
    await prisma.pricingCategory.update({ where: { id: recordId.parse(id) }, data: { isActive: false } });
    mode = "archived";
  }
  invalidatePublicPricing();
  return { mode };
}

export async function setCategoryActive(id: string, isActive: boolean) {
  await requirePermission("canPricing");
  await prisma.pricingCategory.update({ where: { id: recordId.parse(id) }, data: { isActive: z.boolean().parse(isActive) } });
  invalidatePublicPricing();
}

export async function addTier(categoryId: string, hours: number, price: number, original: number) {
  await requirePermission("canPricing");
  await prisma.pricingTier.create({ data: { categoryId: recordId.parse(categoryId), hours: z.number().int().min(1).max(24).parse(hours), price: money.parse(price), original: money.parse(original) } });
  invalidatePublicPricing();
}

export async function deleteTier(tierId: string) {
  await requirePermission("canPricing");
  await prisma.pricingTier.delete({ where: { id: recordId.parse(tierId) } });
  invalidatePublicPricing();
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
  const actor=await requirePermission("canPricing"),key=recordId.parse(id);
  return serializable(async tx=>{
   const coupon=await tx.coupon.findUnique({where:{id:key},select:{code:true,usedCount:true}});
   if(!coupon)return {mode:"deleted" as const};
   const referenced=coupon.usedCount>0||!!await tx.booking.findFirst({where:{couponCode:coupon.code},select:{id:true}});
   if(referenced){await tx.coupon.update({where:{id:key},data:{isActive:false}});await tx.accountAudit.create({data:{actorId:actor.id,event:"coupon.archived"}});return {mode:"archived" as const};}
   await tx.coupon.delete({where:{id:key}});await tx.accountAudit.create({data:{actorId:actor.id,event:"coupon.deleted"}});return {mode:"deleted" as const};
  });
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
  const user=await requirePermission("canBookings");
  try{return await prisma.$transaction(tx=>readBookingStatistics(tx,user.isOwner),{isolationLevel:"RepeatableRead",timeout:12000});}
  catch(e){await recordIncident("admin.overview",e);throw Error("Statistics unavailable");}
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

// Re-read the actor and target inside the serializable write transaction.
// A stale page or an already-revoked session cannot grant/remove access.
async function freshTeamActor(tx: Prisma.TransactionClient, session: {id:string; sessionVersion:number}) {
  return tx.teamMember.findUnique({
    where:{id:session.id,sessionVersion:session.sessionVersion,canTeam:true,mustChangePassword:false,
      OR:[{lockedUntil:null},{lockedUntil:{lte:new Date()}}]},
    select:teamSelect,
  });
}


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
  const actor = await getAccountSession();
  if (!actor?.canTeam || actor.mustChangePassword) return {error:"راجع صلاحية إدارة الفريق أو سجّل الدخول من جديد"};
  const parsed = z.object({
    name:z.string(), username:z.string(), password:z.string(),
    canBookings: z.boolean(), canSets: z.boolean(), canPricing: z.boolean(), canTeam: z.boolean(),
    canSettings: z.boolean(), canPortfolio: z.boolean().default(false), canQuotations: z.boolean().default(false),
  }).strict().safeParse(input);
  if (!parsed.success) return {error:"راجع بيانات العضو والصلاحيات"};
  const error = memberError(parsed.data);
  if (error) return {error};
  const {password,name,username,...grants} = parsed.data;
  if (!canGrantTeamPermissions(actor, grants)) {
    return {error:"مش مسموحلك تمنح صلاحية مش عندك"};
  }
  try {
    const passwordHash=await hashPassword(password);
    const created = await serializable(async tx=>{
      const fresh = await freshTeamActor(tx, actor);
      if (!fresh || !canGrantTeamPermissions(fresh, grants)) return false;
      const row=await tx.teamMember.create({data:{...grants,name:name.trim(),username:username.trim(),passwordHash},select:{id:true}});
      await tx.accountAudit.create({data:{actorId:fresh.id,memberId:row.id,event:"team.member_added"}});
      return true;
    });
    return created ? {ok:true} as const : {error:"راجع صلاحية إدارة الفريق أو سجّل الدخول من جديد"};
  } catch (cause) {
    if (cause && typeof cause==="object" && "code" in cause && cause.code==="P2002") {
      return {error:"اسم المستخدم ده موجود بالفعل. اختار اسم تاني"};
    }
    console.error("team.create failed");
    return {error:"تعذر حفظ الحساب. راجع قائمة الفريق قبل إعادة المحاولة"};
  }
}

export async function removeTeamMember(id: string) {
  const actor = await getAccountSession();
  if (!actor?.canTeam || actor.mustChangePassword) throw new Error("مش مسموحلك تعدل الحساب ده");
  const memberId=recordId.parse(id);
  await serializable(async tx=>{
    const fresh=await freshTeamActor(tx,actor);
    const member=await tx.teamMember.findUnique({where:{id:memberId},select:teamSelect});
    if (!fresh || !member || !canAlterTeamMember(fresh,member)) throw new Error("مش مسموحلك تعدل الحساب ده");
    await tx.teamMember.delete({where:{id:member.id}});
    await tx.accountAudit.create({data:{actorId:fresh.id,memberId:member.id,event:"team.member_removed"}});
  });
}

export async function toggleTeamPermission(id: string, key: Permission, value: boolean) {
  const actor = await getAccountSession();
  if (!actor?.canTeam || actor.mustChangePassword) throw new Error("مش مسموحلك تعدل الحساب ده");
  const field=permission.parse(key), allowed=z.boolean().parse(value), memberId=recordId.parse(id);
  await serializable(async tx=>{
    const fresh=await freshTeamActor(tx,actor);
    const member=await tx.teamMember.findUnique({where:{id:memberId},select:teamSelect});
    if (!fresh || !member || !canAlterTeamMember(fresh,member,field)) throw new Error("مش مسموحلك تعدل الحساب ده");
    if (member[field] === allowed) return;
    // Re-authentication is required after a real change in privileges.
    await tx.teamMember.update({where:{id:member.id},data:{[field]:allowed,sessionVersion:{increment:1}}});
    await tx.accountAudit.create({data:{actorId:fresh.id,memberId:member.id,event:"team.permission_updated"}});
  });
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
 // Retired legacy mutation: all new sales must record a payment method.
 return {error:"استخدم قسم باقات ورصيد الساعات لتسجيل البيع وطريقة الدفع"};

}
export async function redeemHoursWallet(input:{walletId:string;setId:string;date:string;startTime:string;hours:number;whatsappConsent?:boolean;expectedConsentPhone?:string}):Promise<{ok?:boolean;error?:string;bookingId?:string;whatsapp?:string}>{
 const user=await requirePermission("canBookings");
 const parsed=hoursRedemptionInput.safeParse(input);
 if(!parsed.success){
  const field=parsed.error.issues[0]?.path[0];
  return {error:field==="startTime"?"اختار وقتًا صحيحًا بصيغة الساعة والدقيقة":field==="date"?"اختار تاريخًا صحيحًا":field==="hours"?"مدة الجلسة لازم تكون من ساعة إلى 12 ساعة":"اختار رصيدًا ولوكيشن صالحين"};
 }
 try{const result=await serializable(async tx=>{
  const r=await redeemHoursInTransaction(tx,parsed.data,user.id);
  if(!r.bookingId)return r;
  if(input.whatsappConsent===true){const booking=await tx.booking.findUniqueOrThrow({where:{id:r.bookingId},select:{customerPhone:true}});if(egyptPhone(input.expectedConsentPhone)&&egyptPhone(input.expectedConsentPhone)===egyptPhone(booking.customerPhone))await tx.booking.update({where:{id:r.bookingId},data:consentFields(true,booking.customerPhone,"staff_verified"),select:{id:true}});}
  return {...r,whatsapp:await enqueueConfirmation(tx,r.bookingId,user.id)};
 });if(result.bookingId&&"whatsapp" in result&&result.whatsapp==="queued"){const id=result.bookingId;await scheduleWhatsApp(id);}return result;}
 catch(e){if(isCapacityConflict(e))return {error:"الميعاد محجوز"};await recordIncident("booking.wallet",e);return {error:"تعذر حفظ الحجز. لم يتم خصم أي ساعات؛ حاول مرة أخرى."};}
}

export async function loadBookingPage(page:number,search:string,status:string){
 await requirePermission("canBookings");
 const parsed=z.object({page:z.number().int().min(1).max(10000),search:z.string().trim().max(100),status:z.enum(["","confirmed","pending_deposit","pending_verification","cancelled","archived"])}).parse({page,search,status});
 return queryBookingPage(parsed.page,parsed.search,parsed.status);
}

export async function setCancelledBookingArchive(input:unknown){
 const user=await requirePermission("canBookings");
 if(!user.isOwner)return {error:"صاحب الحساب فقط يمكنه مسح الحجوزات أو استعادتها"};
 const v=bookingArchiveInput.safeParse(input);if(!v.success)return {error:"الحجز غير صالح"};
 try{return await serializable(tx=>setBookingArchiveInTransaction(tx,v.data,user));}
 catch(e){await recordIncident("booking.archive",e);return {error:"تعذر تغيير الأرشيف؛ حاول مرة أخرى"};}
}

export async function getBookingManagement(id:string){
 const user=await requirePermission("canBookings");recordId.parse(id);
 const b=await prisma.booking.findUnique({where:{id},select:{id:true,setId:true,date:true,startTime:true,tierHours:true,status:true,updatedAt:true,price:true,discountAmount:true,depositAmount:true,categoryId:true,cancellationHours:true,reelCount:true,reelPackageName:true}});
 if(!b)return null;
 const [entry,history]=await Promise.all([prisma.hoursEntry.findFirst({where:{bookingId:id,kind:"redeem"},select:{wallet:{select:{remainingHours:true,totalHours:true,expiresAt:true}}}}),prisma.bookingAudit.findMany({where:{bookingId:id},orderBy:{createdAt:"desc"},take:30,select:{id:true,event:true,actorId:true,details:true,createdAt:true}})]);
 const [totals,tiers,payments]=await Promise.all([paymentTotals(prisma,id),prisma.pricingTier.findMany({where:{categoryId:b.categoryId,category:{isActive:true}},select:{hours:true,price:true,category:{select:{key:true}}},orderBy:{hours:"asc"}}),user.isOwner?prisma.bookingPayment.findMany({where:{bookingId:id},orderBy:{createdAt:"desc"},take:30,select:{id:true,kind:true,amountCents:true,method:true,reason:true,createdAt:true}}):[]]);
 const actorWhere=user.isOwner?{}:{actorId:user.id};
 const [waJob,waRows]=await Promise.all([
  prisma.whatsAppJob.findFirst({where:{bookingId:id,...actorWhere},select:{state:true,reason:true,createdAt:true,updatedAt:true}}),
  prisma.whatsAppMessage.findMany({where:{sourceId:id,kind:{in:bookingMessageKinds},...actorWhere},take:30,orderBy:{createdAt:"desc"},select:{id:true,kind:true,status:true,errorCode:true,createdAt:true,updatedAt:true}})
 ]);
 return {...b,whatsappTimeline:bookingTimeline(waJob,waRows),totals,tiers:tiers.filter(t=>!isHoursPackage(t.category.key,t.hours)).map(({hours,price})=>({hours,price})),payments:payments.map(p=>({...p,createdAt:p.createdAt.toISOString()})),date:b.date.toISOString().slice(0,10),updatedAt:b.updatedAt.toISOString(),wallet:entry?{...entry.wallet,expiresAt:entry.wallet.expiresAt.toISOString()}:null,cutoff:b.cancellationHours,isOwner:user.isOwner,history:history.map(h=>({...h,details:!user.isOwner&&["booking.payment_recorded","booking.refund_recorded"].includes(h.event)?null:h.details,createdAt:h.createdAt.toISOString()}))};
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
  where:phone?{customerPhone:phone,archivedAt:null}:{date:{gte,lt},status:{not:"cancelled"},archivedAt:null},
  orderBy:[{date:phone?"desc":"asc"},{startTime:"asc"},{id:"asc"}],
  take:301,select:{id:true,date:true,startTime:true,tierHours:true,status:true,createdAt:true,customerName:true,customerPhone:true,price:true,set:{select:{name:true}},category:{select:{label:true}},financialEntries:{select:{kind:true,amountCents:true}}}
 });
 const now=new Date();
 return {truncated:rows.length>300,rows:rows.slice(0,300).map(({financialEntries,date,price,createdAt,...r})=>{
  const net=financialEntries.reduce((sum,p)=>sum+(p.kind==="payment"?p.amountCents:p.kind==="refund"?-p.amountCents:0),0);
  return {...r,requestState:bookingRequestState(r.status,createdAt,date.toISOString().slice(0,10),r.startTime,now),date:date.toISOString().slice(0,10),net:net/100,price,due:Math.max(0,Math.round(price*100)-net)/100};
 })};
}




// Read-only studio-wide capacity, with optional set-specific closures.
// RepeatableRead keeps all rows in one consistent snapshot.
export async function studioDaySchedule(value:string,selectedSetId?:string){
 await requirePermission("canBookings");
 const date=day.parse(value);
 if(selectedSetId)recordId.parse(selectedSetId);
 const {gte,lt}=dateRange(date),ms=86400000,now=new Date();
 return prisma.$transaction(async tx=>{
  const sets=await tx.set.findMany({where:{isActive:true},select:{id:true,name:true},orderBy:{name:"asc"}});
  if(selectedSetId&&!sets.some(s=>s.id===selectedSetId))throw Error("اللوكيشن غير متاح");
  const existing=await activeBookings(tx,date);
  const closures=await tx.blockedSlot.findMany({where:{date:{gte,lt:new Date(lt.getTime()+ms)},OR:selectedSetId?[{setId:null},{setId:selectedSetId}]:[{setId:null}]},select:{date:true}});
  const blocked={today:closures.some(x=>x.date<lt),tomorrow:closures.some(x=>x.date>=lt)};
  const requests=await tx.booking.findMany({where:{archivedAt:null,date:{gte:new Date(gte.getTime()-ms),lt:new Date(lt.getTime()+ms)},OR:[{status:"pending_verification"},{status:"pending_deposit",createdAt:{gt:new Date(now.getTime()-7200000)}}]},select:{date:true,startTime:true,tierHours:true,status:true,createdAt:true},orderBy:{id:"asc"},take:301});
  const pending=requests.slice(0,300).filter(r=>["deposit","review"].includes(bookingRequestState(r.status,r.createdAt,r.date.toISOString().slice(0,10),r.startTime,now)??"")).map(r=>({...r,dayOffset:Math.floor((r.date.getTime()-gte.getTime())/ms)}));
  const slots=Array.from({length:24},(_,i)=>{
   const time=String(i).padStart(2,"0")+":00";
   // Existing occupancy is visible even for an earlier hour or a legacy closure.
   const occupied=existing.some(r=>overlaps(time,1,r)),reason=occupied?"booked":scheduleReason(time,1,existing,blocked)||(!isFutureBookingSlot(date,time,now)?"past":"available");
   return {time,reason,requests:pending.filter(r=>overlaps(time,1,r)).length};
  });
  return {sets,slots,truncated:requests.length>300,checkedAt:now.toISOString()};
 },{isolationLevel:"RepeatableRead"});
}

const availabilityPreviewInput=z.object({setId:recordId,date:day,startTime:time,hours:z.number().int().min(1).max(24),excludeBookingId:recordId.optional()});
export async function previewAdminAvailability(input:unknown){
 await requirePermission("canBookings");
 const parsed=availabilityPreviewInput.safeParse(input);
 if(!parsed.success)return {available:false,reason:"اختار اللوكيشن والتاريخ والميعاد والمدة أولاً",historical:false};
 const v=parsed.data,now=new Date(),historical=!isFutureBookingSlot(v.date,v.startTime,now);
 return prisma.$transaction(async tx=>{
  const selected=await tx.set.findFirst({where:{id:v.setId,isActive:true},select:{id:true}});
  if(!selected)return {available:false,reason:"اللوكيشن غير متاح",historical};
  const old=v.excludeBookingId?await tx.booking.findUnique({where:{id:v.excludeBookingId},select:{status:true,date:true,startTime:true,tierHours:true}}):null;
  if(v.excludeBookingId&&(!old||old.status==="cancelled"))return {available:false,reason:"الحجز غير متاح للتعديل",historical};
  if(old&&(historical||!isFutureBookingSlot(old.date.toISOString().slice(0,10),old.startTime,now)))return {available:false,reason:"لا يمكن نقل حجز بدأ أو انتهى",historical};
  const same=!!old&&old.date.toISOString().slice(0,10)===v.date&&old.startTime===v.startTime&&old.tierHours===v.hours;
  const conflict=await bookingConflict(tx,v.setId,v.date,v.startTime,v.hours,v.excludeBookingId,same);
  return {available:!conflict,reason:conflict??"",historical};
 },{isolationLevel:"RepeatableRead"});
}

