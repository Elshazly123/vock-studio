"use client";
import StudioHealth from "./StudioHealth";
import {StudioBoard} from "./StudioBoard";
import StudioAgenda from "./StudioAgenda";

import { memberError, passwordHint } from "../lib/team-validation";
import { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import DepositPolicyPanel from "./DepositPolicyPanel";
import BookingManagementPanel,{CancellationPolicyPanel} from "./BookingManagementPanel";
import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import { csvCell } from "@/lib/csv";
import { useRouter } from "next/navigation";
import type { SessionPayload } from "@/lib/auth";
import { formatEGP, depositFor, hoursLabel, toWhatsappLink, type DepositPolicyData } from "@/lib/types";
import {
  logout,
  confirmBooking,
  issueBookingRecovery,
  deleteBooking,
  createBookingAdmin,
  addSet,
  updateSet,
  deleteSet,
  addSetImage,
  removeSetImage,
  updateTier,
  addCategory,
  deleteCategory,
  setCategoryActive,
  addTier,
  deleteTier,
  addTeamMember,
  removeTeamMember,
  toggleTeamPermission,
  addBlockedSlot,
  removeBlockedSlot,
  updateSettings,
  getCoupons,
  addCoupon,
  toggleCoupon,
  deleteCoupon,
  getWaitlist,
  removeWaitlistEntry,
  getStats,
  loadBookingPage,
  loadAdminSettings,
  updateInstagramPosts,
  updateHeroImages,
  updateHeroVideo,
} from "@/lib/admin-actions";

const HeroControlPanel=dynamic(()=>import("./HeroControlPanel"));
const PortfolioManager = dynamic(() => import("./PortfolioManager"));
const ConversionDashboard=dynamic(()=>import("./ConversionDashboard"));
const HoursWalletPanel=dynamic(()=>import("./HoursWalletPanel"));

type BookingRow = {
  conflict?: string;
  id: string;
  customerName: string;
  customerPhone: string;
  date: string;
  startTime: string;
  depositAmount: number;
  status: string;
  set: { name: string };
  category: { label: string };
  tierHours: number;
  paymentProofUrl: string | null;
  createdAt: string;
};

type SetRow = {
  id: string;
  name: string;
  tag: string;
  description: string;
  images: string; // JSON string
  isActive: boolean;
};

type TierRow = { id: string; hours: number; price: number; original: number };
type CategoryRow = { id: string; key: string; label: string; isActive: boolean; tiers: TierRow[] };
type SettingsRow = {
  whatsappNumber: string;
  address: string;
  transferNumber: string;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  instagramPosts: string[];
  heroImages: string[];
  heroVideoUrl: string | null;
};

type TeamRow = {
  id: string;
  name: string;
  username: string;
  isOwner: boolean;
  canBookings: boolean;
  canSets: boolean;
  canPricing: boolean;
  canTeam: boolean;
  canSettings: boolean;
  canPortfolio: boolean;
  canQuotations: boolean;
};

type BlockedSlotRow = { id: string; date: string; setId: string | null; reason: string | null };

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  pending_deposit: { label: "مستني تحويل", cls: "text-neutral-500" },
  pending_verification: { label: "بانتظار المراجعة", cls: "text-orange-400" },
  confirmed: { label: "مؤكد", cls: "text-orange-500" },
  cancelled: {label:"ملغي",cls:"text-red-400"},
};

export default function AdminDashboard({
  user,
  initialBookings,
  initialBookingTotal,
  initialSets,
  initialCategories,
  initialDepositPolicy,
  initialTeam,
  initialBlockedSlots,
  locale,
}: {
  user: SessionPayload;
  initialBookings: BookingRow[];
  initialBookingTotal:number;
  initialSets: SetRow[];
  initialCategories: CategoryRow[];
  initialDepositPolicy: DepositPolicyData;
  initialTeam: TeamRow[];
  initialBlockedSlots: BlockedSlotRow[];
  locale: Locale;
}) {
  const router = useRouter();
  const ar = locale === "ar";
  const tabs = [
    {id:"health",label:ar?"حالة النظام":"System health",show:user.isOwner},
    { id: "bookings", label: ar ? "الحجوزات" : "Bookings", show: user.canBookings },
    {id:"agenda",label:ar?"الأسبوع والعملاء":"Week & customers",show:user.canBookings},
    {id:"crm",label:ar?"العملاء":"CRM",show:user.canBookings},
    {id:"jobs",label:ar?"المونتاج":"Editing",show:user.canBookings},
    {id:"links",label:ar?"ربط الأعمال":"Project sets",show:user.isOwner||user.canPortfolio},
    {id:"stories",label:ar?"التقييمات والكواليس":"Stories",show:user.isOwner||user.canSettings},
    {id:"hours",label:ar?"رصيد الساعات":"Hours balance",show:user.canBookings},
    { id: "availability", label: ar ? "المواعيد" : "Availability", show: user.canBookings },
    { id: "waitlist", label: ar ? "قائمة الانتظار" : "Waitlist", show: user.canBookings },
    { id: "sets", label: ar ? "السيتات والصور" : "Sets & photos", show: user.canSets },
    { id: "pricing", label: ar ? "الأسعار" : "Pricing", show: user.canPricing },
    { id: "deposit", label: ar ? "إعدادات العربون" : "Deposit settings", show: user.isOwner || user.canPricing },
    { id: "coupons", label: ar ? "الكوبونات" : "Coupons", show: user.canPricing },
    { id: "team", label: ar ? "الفريق والصلاحيات" : "Team & permissions", show: user.canTeam },
    { id: "conversions", label: ar ? "تحويلات الموقع" : "Website conversions", show: user.isOwner },
    { id: "portfolio", label: ar ? "معرض الأعمال" : "Portfolio", show: user.isOwner || user.canPortfolio },
    { id: "hero", label: ar ? "التحكم في الهيرو" : "Hero control", show: user.canSettings },
    { id: "settings", label: ar ? "الإعدادات العامة" : "General settings", show: user.canSettings },
  ].filter((t) => t.show);
  const [selectedTab, setTab] = useState(tabs[0]?.id ?? "");
  const tab = tabs.some((t) => t.id === selectedTab) ? selectedTab : (tabs[0]?.id ?? "");

  async function handleLogout() {
    await logout();
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <section className="mx-auto max-w-4xl px-5 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 break-words text-sm text-neutral-400">
          {ar ? "مسجل دخول كـ" : "Signed in as"} <span className="text-orange-500">{user.name}</span>
        </p>
        <button type="button" onClick={handleLogout} className="rounded-sm px-3 py-2 text-sm text-neutral-400 hover:text-orange-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
          {ar ? "تسجيل خروج" : "Sign out"}
        </button>
      </div>

      <nav aria-label={ar ? "أقسام لوحة التحكم" : "Dashboard sections"} className="mb-8 flex flex-wrap gap-2">
        {(user.isOwner || user.canQuotations) && <Link href="/admin/quotations" className="inline-flex min-h-10 items-center rounded-sm border border-orange-500/50 px-4 py-2 text-sm font-semibold text-orange-300 hover:bg-orange-500/10">{ar ? "عروض الأسعار" : "Quotations"}</Link>}
        <Link href="/admin/account" className="inline-flex min-h-10 items-center gap-2 rounded-sm border border-orange-500 bg-orange-500/10 px-4 py-2 text-sm font-semibold text-orange-300 hover:bg-orange-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
            <path d="m9 12 2 2 4-4" />
          </svg>
          {ar ? "أمان الحساب" : "Account security"}
        </Link>
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={tab === t.id}
            onClick={() => setTab(t.id)}
            className={
              "min-h-10 rounded-sm border px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500 " +
              (tab === t.id ? "border-orange-500 bg-orange-600 text-white" : "border-neutral-800 text-neutral-300 hover:border-neutral-600")
            }
          >
            {t.label}
          </button>
        ))}
      </nav>

      {!tab && <p className="rounded-sm border border-neutral-800 p-4 text-sm text-neutral-300">
        {ar ? "لا توجد أقسام عمل متاحة لحسابك حاليًا. يمكنك إدارة كلمة السر وطرق الاستعادة من أمان الحساب." : "No work sections are currently assigned to your account. You can manage your password and recovery methods in Account security."}
      </p>}

      {tab === "bookings" && <BookingsTab initialBookings={initialBookings} initialTotal={initialBookingTotal} sets={initialSets} categories={initialCategories} />}
      {tab==="health"&&user.isOwner&&<StudioHealth/>}
      {tab==="agenda"&&user.canBookings&&<StudioAgenda ar={ar}/>}
      {["crm","jobs","links","stories"].includes(tab)&&<StudioBoard key={tab} mode={tab}/>}
      {tab==="hours"&&user.canBookings&&<HoursWalletPanel sets={initialSets} tiers={initialCategories.find(c=>c.key==="location")?.tiers.filter(t=>t.hours>=20)??[]} canSell={user.canPricing}/>}
      {tab === "availability" && <AvailabilityTab blockedSlots={initialBlockedSlots} sets={initialSets} />}
      {tab === "waitlist" && <WaitlistTab sets={initialSets} />}
      {tab === "sets" && <SetsTab sets={initialSets} />}
      {tab === "pricing" && <PricingTab categories={initialCategories} depositPolicy={initialDepositPolicy} />}
      {tab === "deposit" && (user.isOwner || user.canPricing) && <><DepositPolicyPanel policy={initialDepositPolicy} locale={locale} />{user.isOwner&&<CancellationPolicyPanel/>}</>}
      {tab === "coupons" && <CouponsTab />}
      {tab === "team" && <TeamTab team={initialTeam} actor={user} />}
      {tab === "conversions" && user.isOwner && <ConversionDashboard locale={locale}/>}
      {tab === "portfolio" && (user.isOwner || user.canPortfolio) && <PortfolioManager locale={locale} />}
      {tab === "hero" && user.canSettings && <HeroControlPanel locale={locale}/>}
      {tab === "settings" && user.canSettings && <DeferredSettingsTab locale={locale} />}
    </section>
  );
}

function DeferredSettingsTab({ locale }: { locale: Locale }) {
  const [settings, setSettings] = useState<SettingsRow | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setFailed(false);
    loadAdminSettings().then(value => { if (active) setSettings(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]);
  const ar = locale === "ar";
  if (failed) return <div role="alert" className="space-y-3"><p>{ar ? "تعذر تحميل الإعدادات" : "Could not load settings"}</p><button type="button" className="btn-secondary" onClick={() => setAttempt(v => v + 1)}>{ar ? "إعادة المحاولة" : "Retry"}</button></div>;
  if (!settings) return <p role="status">{ar ? "جاري تحميل الإعدادات…" : "Loading settings…"}</p>;
  return <SettingsTab settings={settings} />;
}

function BookingsTab({ initialBookings,initialTotal, sets, categories }: { initialBookings: BookingRow[];initialTotal:number; sets: SetRow[]; categories: CategoryRow[] }) {
  const router = useRouter();
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [showManualForm, setShowManualForm] = useState(false);
  const [manageId,setManageId]=useState<string|null>(null);
  const [bookings,setBookings]=useState(initialBookings),[total,setTotal]=useState(initialTotal),[page,setPage]=useState(1),[search,setSearch]=useState(""),[status,setStatus]=useState(""),[loading,setLoading]=useState(false),[query,setQuery]=useState("");
  async function load(p=page,q=query,st=status){
    setLoading(true);
    try{const r=await loadBookingPage(p,q,st);setBookings(r.rows);setTotal(r.total);setPage(r.page);setQuery(q);setStatus(st);}
    catch{window.alert("تعذر تحميل الحجوزات");}finally{setLoading(false);}
  }

  async function confirm(id: string) {
    try { const result = await confirmBooking(id);
      if (result.error) window.alert(result.error);
      await load();router.refresh();
    } catch {window.alert("تعذر تأكيد الحجز. راجع المواعيد وحالة الحجز.");}
  }

  async function handleDelete(id: string, customerName: string) {
    if (!window.confirm(`إلغاء حجز "${customerName}" وتحرير الموعد؟ السجل هيفضل محفوظ. راجع أي مبالغ مدفوعة قبل الإلغاء.`)) return;
    try {const res=await deleteBooking(id);if(res.error)window.alert(res.error);await load();router.refresh();}catch{window.alert("تعذر إلغاء الحجز.");}
  }

  async function copyRecovery(id: string) {
    try {
      const token = await issueBookingRecovery(id);
      if (!token) return;
      await navigator.clipboard.writeText(`${window.location.hostname === "manage.vockstudio.com" ? "https://vockstudio.com" : window.location.origin}/book/access#${token}`);
      window.alert("تم نسخ رابط صالح لمدة ساعة. أرسله للعميل بعد التحقق من هويته.");
    } catch {
      window.alert("تعذّر نسخ رابط الحجز");
    }
  }

  const stalePending = bookings.filter((b) => {
    if (b.status !== "pending_verification") return false;
    return Date.now() - new Date(b.createdAt).getTime() > 2 * 60 * 60 * 1000;
  });

  function exportCsv() {
    const rows = [
      ["الاسم", "الموبايل", "السيت", "الباقة", "المدة", "التاريخ", "الوقت", "الديبوزيت", "الحالة"],
      ...bookings.map((b) => [
        b.customerName,
        b.customerPhone,
        b.set.name,
        b.category.label,
        `${b.tierHours} ${hoursLabel(b.tierHours)}`,
        b.date.slice(0, 10),
        b.startTime,
        String(b.depositAmount),
        STATUS_MAP[b.status]?.label ?? b.status,
      ]),
    ];
    const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vock-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="font-black tracking-tight text-2xl text-neutral-50">الحجوزات ({total})</h1>
        <div className="flex gap-2">
          <button onClick={() => setShowManualForm((v) => !v)} className="rounded-sm border border-orange-500 px-3 py-1.5 text-xs text-orange-400 hover:bg-orange-600 hover:text-white">
            {showManualForm ? "إلغاء" : "+ حجز يدوي"}
          </button>
          <button onClick={exportCsv} className="rounded-sm border border-neutral-700 px-3 py-1.5 text-xs text-neutral-300 hover:border-orange-500 hover:text-orange-400">
            تصدير الصفحة CSV
          </button>
        </div>
      </div>

      {showManualForm && (
        <ManualBookingForm
          sets={sets}
          categories={categories}
          onDone={() => {
            setShowManualForm(false);
            void load(1);router.refresh();
          }}
        />
      )}
      <StatsSummary />
      <form className="mt-5 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void load(1,search,status);}}><input className="min-w-0 flex-1 rounded border border-neutral-700 bg-neutral-950 px-3 py-2" value={search} onChange={e=>setSearch(e.target.value)} placeholder="بحث بالاسم أو الموبايل"/><select className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2" value={status} onChange={e=>{void load(1,search,e.target.value);}} disabled={loading}><option value="">كل الحالات</option><option value="confirmed">مؤكد</option><option value="pending_deposit">انتظار العربون</option><option value="pending_verification">انتظار المراجعة</option><option value="cancelled">ملغي</option></select><button className="btn-secondary" disabled={loading}>بحث</button><a href="/admin/bookings/export" className="btn-secondary">تصدير الكل CSV</a></form>
      {stalePending.length > 0 && (
        <div className="mt-4 rounded-sm border border-orange-500/50 bg-orange-500/10 p-3 text-sm text-orange-300">
          ⚠️ فيه {stalePending.length} حجز مستني مراجعتك من أكتر من ساعتين. راجعهم بأسرع وقت.
        </div>
      )}
      <p className="mt-5 text-xs text-neutral-500">راجع صورة إثبات التحويل ثم اضغط "تأكيد" جنب الحجز.</p>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-neutral-800 text-right text-neutral-500">
              <th className="py-2 pr-2">العميل</th>
              <th className="py-2 pr-2">السيت</th>
              <th className="py-2 pr-2">الباقة</th>
              <th className="py-2 pr-2">الميعاد</th>
              <th className="py-2 pr-2">الديبوزيت</th>
              <th className="py-2 pr-2">الإثبات</th>
              <th className="py-2 pr-2">الحالة</th>
              <th className="py-2 pr-2"></th>
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 && (
              <tr><td colSpan={8} className="py-8 text-center text-neutral-500">مفيش حجوزات لسه.</td></tr>
            )}
            {bookings.map((b) => {
              const st = STATUS_MAP[b.status] ?? STATUS_MAP.pending_deposit;
              return (
                <tr key={b.id} className="border-b border-neutral-900">
                  <td className="py-2 pr-2 text-neutral-200">
                    {b.customerName}
                    <div dir="ltr" className="font-mono text-[11px] text-neutral-500">{b.customerPhone}</div>
                  </td>
                  <td className="py-2 pr-2 text-neutral-400">{b.set.name}</td>
                  <td className="py-2 pr-2 text-neutral-400">{b.category.label} · {b.tierHours}س</td>
                  <td className="py-2 pr-2 font-mono text-xs text-neutral-400">{b.date.slice(0, 10)} — {b.startTime}</td>
                  <td className="py-2 pr-2">{formatEGP(b.depositAmount)}</td>
                  <td className="py-2 pr-2">
                    {b.paymentProofUrl ? (
                      <button type="button" onClick={() => setLightbox(b.paymentProofUrl)} className="rounded-sm border border-neutral-700 px-2.5 py-1 text-xs text-orange-400 hover:border-orange-500">
                        عرض الإثبات
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-600">—</span>
                    )}
                  </td>
                  <td className={"py-2 pr-2 " + st.cls}>{st.label}{b.conflict&&<strong className="mt-1 block max-w-44 whitespace-normal text-xs text-amber-300">{b.conflict==="confirmed"?"تعارض مع حجز مؤكد أو ساعة التجهيز":b.conflict==="review"?"طلب متعارض قيد المراجعة. راجع التحويلات قبل التأكيد":"طلب تاني على نفس الفترة أو ساعة التجهيز"}</strong>}</td>
                  <td className="py-2 pr-2">
                    <div className="flex gap-2">
                      {["pending_deposit","pending_verification"].includes(b.status) && (
                        <button onClick={() => confirm(b.id)} className="rounded-sm border border-orange-500 px-2.5 py-1 text-xs text-orange-400 hover:bg-orange-600 hover:text-white">
                          تأكيد
                        </button>
                      )}
                      {b.status === "confirmed" && (
                        <a
                          href={toWhatsappLink(
                            b.customerPhone,
                            `أهلاً ${b.customerName} 👋\nحجزك في VOCK اتأكد ✅\n\nالسيت: ${b.set.name}\nالباقة: ${b.category.label} · ${b.tierHours} ${hoursLabel(b.tierHours)}\nالميعاد: ${b.date.slice(0, 10)} — ${b.startTime}\n\nمستنينك، لو محتاج أي حاجة كلمنا هنا.`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-sm border border-green-600 px-2.5 py-1 text-xs text-green-400 hover:bg-green-600 hover:text-white"
                        >
                          واتساب تأكيد
                        </a>
                      )}
                      <button onClick={() => copyRecovery(b.id)} className="rounded-sm border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400">
                        نسخ رابط الحجز
                      </button>
                      <button onClick={()=>setManageId(b.id)} className="rounded-sm border border-orange-500 px-2.5 py-1 text-xs text-orange-400">{b.status==="cancelled"?"سجل الحجز":"إدارة / تعديل"}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex justify-between items-center text-sm"><button className="btn-secondary" disabled={loading||page<=1} onClick={()=>void load(page-1)}>السابق</button><span>{page} / {Math.max(1,Math.ceil(total/50))}</span><button className="btn-secondary" disabled={loading||page*50>=total} onClick={()=>void load(page+1)}>التالي</button></div>
      {manageId&&<BookingManagementPanel key={manageId} id={manageId} sets={sets} onClose={()=>setManageId(null)} onSaved={()=>{void load();router.refresh();}}/>}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-6"
        >
          <img src={lightbox} alt="إثبات التحويل" className="max-h-[85vh] max-w-full rounded-sm border border-neutral-700 object-contain" />
          <button onClick={() => setLightbox(null)} className="absolute left-6 top-6 text-2xl text-white hover:text-orange-500">
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function AvailabilityTab({ blockedSlots, sets }: { blockedSlots: BlockedSlotRow[]; sets: SetRow[] }) {
  const router = useRouter();
  const [date, setDate] = useState("");
  const [setId, setSetId] = useState(""); // فاضي = الاستوديو كله
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdd() {
    if (!date) return;
    setSaving(true);
    try {
      const result=await addBlockedSlot({date,setId:setId||null,reason:reason||undefined});
      if(result.error){window.alert(result.error);return;}
      setDate("");setReason("");router.refresh();
    }catch{window.alert("تعذر قفل اليوم. حاول مرة أخرى.");}
    finally{setSaving(false);}
  }

  async function handleRemove(id: string) {
    await removeBlockedSlot(id);
    router.refresh();
  }

  return (
    <div>
      <h1 className="font-black tracking-tight text-2xl text-neutral-50">إدارة المواعيد</h1>
      <p className="mt-1 text-xs text-neutral-500">
        اقفل يوم إجازة أو صيانة — إما على كل السيتات، أو على سيت واحد بس.
      </p>

      <div className="card-frame mt-6 grid gap-3 p-4 sm:grid-cols-4">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
        <select
          value={setId}
          onChange={(e) => setSetId(e.target.value)}
          className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          <option value="">كل السيتات (الاستوديو كله)</option>
          {sets.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <input
          placeholder="السبب (اختياري)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        />
        <button
          onClick={handleAdd}
          disabled={saving || !date}
          className="rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {saving ? "جاري القفل..." : "قفل اليوم ده"}
        </button>
      </div>

      <div className="mt-6 space-y-2">
        {blockedSlots.length === 0 && (
          <p className="text-sm text-neutral-500">مفيش أيام مقفولة دلوقتي.</p>
        )}
        {blockedSlots.map((b) => {
          const setName = b.setId ? sets.find((s) => s.id === b.setId)?.name ?? "سيت محذوف" : "كل السيتات";
          return (
            <div key={b.id} className="flex items-center justify-between rounded-sm border border-neutral-800 bg-neutral-900 p-3 text-sm">
              <div>
                <span className="font-mono text-neutral-200">{b.date.slice(0, 10)}</span>
                <span className="mx-2 text-neutral-600">·</span>
                <span className="text-neutral-400">{setName}</span>
                {b.reason && <span className="mx-2 text-neutral-600">· {b.reason}</span>}
              </div>
              <button onClick={() => handleRemove(b.id)} className="text-xs text-neutral-500 hover:text-red-400">
                فتح اليوم ده ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SetsTab({ sets }: { sets: SetRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleAdd() {
    setBusy(true);
    await addSet();
    router.refresh();
    setBusy(false);
  }

  async function handleUpdate(id: string, field: "name" | "tag" | "description", value: string) {
    await updateSet(id, { [field]: value });
  }

  async function handleDelete(id: string) {
    setBusy(true);
    const res = await deleteSet(id);
    if (res.mode === "archived") {
      alert("السيت ده ليه حجوزات مسجلة عليه، فمينفعش يتمسح نهائي — تم إخفاؤه من الموقع بدل كده (مش هيبان للعملاء، لكن سجل حجوزاته القديمة محفوظ).");
    }
    router.refresh();
    setBusy(false);
  }

  async function handleAddImage(setId: string, file: File) {
    const dataUrl = await resizeToDataUrl(file, 900);
    await addSetImage(setId, dataUrl);
    router.refresh();
  }

  async function handleRemoveImage(setId: string, index: number, expectedImage: string) {
    try { await removeSetImage(setId, index, expectedImage); }
    catch { window.alert("الصور اتغيرت أو تعذر الحذف. راجع الصور وحاول تاني."); }
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-black tracking-tight text-xl text-neutral-50">السيتات والصور ({sets.length})</h2>
        <button onClick={handleAdd} disabled={busy} className="rounded-sm border border-orange-500 px-4 py-2 text-sm font-semibold text-orange-400 hover:bg-orange-600 hover:text-white">
          + سيت جديد
        </button>
      </div>

      <div className="space-y-4">
        {sets.map((s) => {
          const images: string[] = JSON.parse(s.images || "[]");
          return (
            <div key={s.id} className="rounded-sm border border-neutral-800 bg-neutral-900 p-4">
              <div className="mb-2 flex items-center justify-between">
                {!s.isActive && (
                  <span className="rounded-sm bg-neutral-800 px-2 py-0.5 font-mono text-[10px] text-neutral-400">
                    مخفي من الموقع
                  </span>
                )}
                <div className="mr-auto flex gap-3">
                  {!s.isActive && (
                    <button
                      onClick={async () => {
                        await updateSet(s.id, { isActive: true });
                        router.refresh();
                      }}
                      className="text-xs text-orange-400 hover:underline"
                    >
                      إظهار تاني
                    </button>
                  )}
                  <button onClick={() => handleDelete(s.id)} className="text-xs text-neutral-500 hover:text-red-400">
                    حذف السيت ✕
                  </button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <EditableField label="اسم السيت" initial={s.name} onSave={(v) => handleUpdate(s.id, "name", v)} />
                <EditableField label="التصنيف" initial={s.tag} onSave={(v) => handleUpdate(s.id, "tag", v)} />
              </div>
              <div className="mt-3">
                <EditableField label="الوصف" initial={s.description} onSave={(v) => handleUpdate(s.id, "description", v)} textarea />
              </div>
              <div className="mt-3">
                <label className="mb-2 block text-xs text-neutral-500">الصور ({images.length})</label>
                <div className="flex flex-wrap gap-3">
                  {images.map((img, i) => (
                    <div key={i} className="relative">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img} alt="" className="h-20 w-20 rounded-sm border border-neutral-800 object-cover" />
                      <button onClick={() => handleRemoveImage(s.id, i, img)} className="absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] text-white">
                        ✕
                      </button>
                    </div>
                  ))}
                  <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-sm border border-dashed border-neutral-700 text-2xl text-neutral-500 hover:border-orange-500 hover:text-orange-500">
                    +
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleAddImage(s.id, e.target.files[0])} />
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function EditableField({
  label,
  initial,
  onSave,
  textarea,
}: {
  label: string;
  initial: string;
  onSave: (v: string) => void;
  textarea?: boolean;
}) {
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(false);

  function handleBlur() {
    if (value !== initial) {
      onSave(value);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    }
  }

  const Comp = textarea ? "textarea" : "input";
  return (
    <div>
      <label className="mb-1 flex items-center gap-2 text-xs text-neutral-500">
        {label} {saved && <span className="text-orange-500">اتحفظ ✓</span>}
      </label>
      <Comp
        value={value}
        onChange={(e: any) => setValue(e.target.value)}
        onBlur={handleBlur}
        rows={textarea ? 2 : undefined}
        className="w-full rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
      />
    </div>
  );
}

function PricingTab({ categories, depositPolicy }: { categories: CategoryRow[]; depositPolicy: DepositPolicyData }) {
  const router = useRouter();
  const [newLabel, setNewLabel] = useState("");
  const [newIncludes, setNewIncludes] = useState("");
  const [addingCat, setAddingCat] = useState(false);

  async function handleUpdate(tierId: string, price: number, original: number) {
    await updateTier(tierId, price, original);
    router.refresh();
  }

  async function handleAddCategory() {
    if (!newLabel.trim()) return;
    setAddingCat(true);
    const includes = newIncludes.split("،").map((s) => s.trim()).filter(Boolean);
    await addCategory({ label: newLabel.trim(), includes });
    setNewLabel("");
    setNewIncludes("");
    setAddingCat(false);
    router.refresh();
  }

  async function handleDeleteCategory(id: string) {
    const res = await deleteCategory(id);
    if (res.mode === "archived") {
      alert("الفئة دي ليها حجوزات مسجلة عليها، فمينفعش تتمسح نهائي — تم إخفاؤها من الموقع بدل كده.");
    }
    router.refresh();
  }

  async function handleDeleteTier(tierId: string) {
    await deleteTier(tierId);
    router.refresh();
  }

  return (
    <div>
      <h2 className="mb-4 font-black tracking-tight text-xl text-neutral-50">الأسعار</h2>
      <div className="space-y-6">
        {categories.map((cat) => (
          <div key={cat.id} className="rounded-sm border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-neutral-50">{cat.label}</h3>
                {!cat.isActive && (
                  <span className="rounded-sm bg-neutral-800 px-2 py-0.5 font-mono text-[10px] text-neutral-400">مخفي</span>
                )}
              </div>
              <div className="flex gap-3">
                {!cat.isActive && (
                  <button
                    onClick={async () => {
                      await setCategoryActive(cat.id, true);
                      router.refresh();
                    }}
                    className="text-xs text-orange-400 hover:underline"
                  >
                    إظهار تاني
                  </button>
                )}
                <button onClick={() => handleDeleteCategory(cat.id)} className="text-xs text-neutral-500 hover:text-red-400">
                  حذف الفئة ✕
                </button>
              </div>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {cat.tiers.map((tier) => (
                <TierEditor key={tier.id} categoryKey={cat.key} depositPolicy={depositPolicy} tier={tier} onSave={handleUpdate} onDelete={handleDeleteTier} />
              ))}
              <AddTierForm categoryId={cat.id} />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-sm border border-dashed border-neutral-700 p-4">
        <p className="mb-3 font-semibold text-neutral-50">إضافة فئة جديدة (مثلاً: فوتوغرافي)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            placeholder="اسم الفئة"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
          <input
            placeholder="المعدات المتضمنة، افصل بينهم بفاصلة عربي (،)"
            value={newIncludes}
            onChange={(e) => setNewIncludes(e.target.value)}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
        <button
          onClick={handleAddCategory}
          disabled={addingCat || !newLabel.trim()}
          className="mt-3 rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {addingCat ? "جاري الإضافة..." : "إضافة الفئة"}
        </button>
        <p className="mt-2 text-[11px] text-neutral-500">
          بعد إضافة الفئة، هتقدر تضيفلها مدد وأسعار من جوه الكارت اللي هيظهر فوق.
        </p>
      </div>
    </div>
  );
}

function AddTierForm({ categoryId }: { categoryId: string }) {
  const router = useRouter();
  const [hours, setHours] = useState("");
  const [price, setPrice] = useState("");
  const [original, setOriginal] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleAdd() {
    const h = Number(hours);
    const p = Number(price);
    const o = Number(original);
    if (!h || !p || !o) return;
    setSaving(true);
    await addTier(categoryId, h, p, o);
    setHours("");
    setPrice("");
    setOriginal("");
    setSaving(false);
    router.refresh();
  }

  return (
    <div className="rounded-sm border border-dashed border-neutral-700 p-3">
      <p className="mb-2 font-mono text-xs text-neutral-500">إضافة مدة جديدة</p>
      <input
        type="number"
        placeholder="عدد الساعات"
        value={hours}
        onChange={(e) => setHours(e.target.value)}
        className="w-full rounded-sm border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100"
      />
      <input
        type="number"
        placeholder="السعر بعد الخصم"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        className="mt-2 w-full rounded-sm border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100"
      />
      <input
        type="number"
        placeholder="السعر الأصلي"
        value={original}
        onChange={(e) => setOriginal(e.target.value)}
        className="mt-2 w-full rounded-sm border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100"
      />
      <button
        onClick={handleAdd}
        disabled={saving}
        className="mt-2 w-full rounded-sm border border-orange-500 py-1.5 text-xs font-semibold text-orange-400 hover:bg-orange-600 hover:text-white disabled:opacity-40"
      >
        + إضافة
      </button>
    </div>
  );
}

function TierEditor({
  tier,
  categoryKey,
  depositPolicy,
  onSave,
  onDelete,
}: {
  tier: TierRow;
  categoryKey: string;
  depositPolicy: DepositPolicyData;
  onSave: (id: string, price: number, original: number) => void | Promise<void>;
  onDelete: (id: string) => void | Promise<void>;
}) {
  const [price, setPrice] = useState(tier.price);
  const [original, setOriginal] = useState(tier.original);
  const percent = original > 0 ? Math.round((1 - price / original) * 100) : 0;

  function handlePercentChange(newPercent: number) {
    const clamped = Math.max(0, Math.min(95, newPercent));
    const newPrice = Math.round((original * (1 - clamped / 100)) / 5) * 5;
    setPrice(newPrice);
    onSave(tier.id, newPrice, original);
  }

  return (
    <div className="rounded-sm border border-neutral-800 p-3">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-mono text-xs text-neutral-500">{tier.hours} {hoursLabel(tier.hours)}</p>
        <button onClick={() => onDelete(tier.id)} className="text-[11px] text-neutral-600 hover:text-red-400">
          ✕
        </button>
      </div>
      <label className="mb-1 block text-[11px] text-neutral-500">السعر الأصلي</label>
      <input
        type="number"
        value={original}
        onChange={(e) => setOriginal(Number(e.target.value))}
        onBlur={() => onSave(tier.id, price, original)}
        className="w-full rounded-sm border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100"
      />
      <label className="mb-1 mt-2 block text-[11px] text-orange-400">نسبة الخصم %</label>
      <input
        type="number"
        value={percent}
        onChange={(e) => handlePercentChange(Number(e.target.value))}
        className="w-full rounded-sm border border-orange-500/40 bg-neutral-950 px-2 py-1.5 text-sm text-orange-300"
      />
      <label className="mb-1 mt-2 block text-[11px] text-neutral-500">السعر بعد الخصم (يتحسب لوحده، أو عدّله يدوي)</label>
      <input
        type="number"
        value={price}
        onChange={(e) => setPrice(Number(e.target.value))}
        onBlur={() => onSave(tier.id, price, original)}
        className="w-full rounded-sm border border-neutral-800 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100"
      />
      <p className="mt-2 font-mono text-[11px] text-orange-500">ديبوزيت متوقع: {formatEGP(depositFor(price,categoryKey,depositPolicy))}</p>
    </div>
  );
}

const PERMISSION_LABELS = {
  canBookings: "متابعة الحجوزات",
  canSets: "تعديل السيتات والصور",
  canPricing: "تعديل الأسعار",
  canTeam: "إدارة الفريق (صلاحية حساسة)",
  canSettings: "تعديل الإعدادات العامة",
  canPortfolio: "إدارة معرض الأعمال",
  canQuotations: "إنشاء عروض الأسعار",
};

function TeamTab({ team, actor }: { team: TeamRow[]; actor: SessionPayload }) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [changeError,setChangeError]=useState("");
  const editable=(m:TeamRow)=>!m.isOwner && m.id!==actor.id &&
    (actor.isOwner || !(Object.keys(PERMISSION_LABELS) as (keyof typeof PERMISSION_LABELS)[]).some(k=>m[k] && !actor[k]));
  const router = useRouter();
  const [newMember, setNewMember] = useState({
    name: "",
    username: "",
    password: "",
    canBookings: actor.canBookings,
    canSets: false,
    canPricing: false,
    canTeam: false,
    canSettings: false,
    canPortfolio: false,
    canQuotations: false,
  });

  async function handleToggle(id: string, key: "canBookings" | "canSets" | "canPricing" | "canTeam" | "canSettings" | "canPortfolio" | "canQuotations", value: boolean) {
    setChangeError(""); setBusy(true);
    try { await toggleTeamPermission(id,key,value); router.refresh(); }
    catch { setChangeError("تعذر تعديل الصلاحية. راجع صلاحياتك وحدّث الصفحة"); }
    finally { setBusy(false); }
  }

  async function handleRemove(id: string) {
    if (!window.confirm("تأكيد حذف الحساب من الفريق؟")) return;
    setChangeError(""); setBusy(true);
    try { await removeTeamMember(id); router.refresh(); }
    catch { setChangeError("تعذر حذف الحساب. راجع صلاحياتك وحدّث الصفحة"); }
    finally { setBusy(false); }
  }

  async function handleAdd() {
    if (busy) return;
    setNotice(""); setError("");
    const problem=memberError(newMember);
    if (problem) { setError(problem); return; }
    setBusy(true);
    try {
    const result=await addTeamMember(newMember);
    if ("error" in result) { setError(result.error); return; }
    setNotice("تمت إضافة " + newMember.name.trim() + " بنجاح");
    setNewMember({ name: "", username: "", password: "", canBookings: actor.canBookings, canSets: false, canPricing: false, canTeam: false, canSettings: false, canPortfolio: false, canQuotations: false });
    router.refresh();
    } catch { setError("تعذر تأكيد الحفظ. راجع قائمة الفريق قبل إعادة المحاولة"); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <h2 className="mb-4 font-black tracking-tight text-xl text-neutral-50">الفريق والصلاحيات</h2>

      {changeError && <p role="alert" className="mb-3 text-red-400">{changeError}</p>}
      <div className="space-y-3">
        {team.map((m) => (
          <div key={m.id} className="rounded-sm border border-neutral-800 bg-neutral-900 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-neutral-50">{m.name} {m.isOwner && <span className="text-xs text-orange-500">(أساسي)</span>}</p>
                <p dir="ltr" className="font-mono text-xs text-neutral-500">{m.username}</p>
              </div>
              {editable(m) && (
                <button disabled={busy} onClick={() => handleRemove(m.id)} className="text-xs text-neutral-500 hover:text-red-400">
                  حذف ✕
                </button>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-3">
              {(["canBookings", "canSets", "canPricing", "canTeam", "canSettings", "canPortfolio", "canQuotations"] as const).map((key) => (
                <label key={key} className="flex items-center gap-2 text-xs text-neutral-300">
                  <input
                    type="checkbox"
                    checked={m[key]}
                    disabled={busy || !editable(m) || (!actor.isOwner && !actor[key])}
                    onChange={(e) => handleToggle(m.id, key, e.target.checked)}
                  />
                  {PERMISSION_LABELS[key]}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      <fieldset disabled={busy} className="mt-8 min-w-0 rounded-sm border border-dashed border-neutral-700 p-4">
        <p className="mb-3 font-semibold text-neutral-50">إضافة مدير/موديريتور جديد</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <input placeholder="الاسم" value={newMember.name} onChange={(e) => setNewMember({ ...newMember, name: e.target.value })} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
          <input placeholder="اسم المستخدم" dir="ltr" value={newMember.username} onChange={(e) => setNewMember({ ...newMember, username: e.target.value })} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
          <input aria-describedby="password-hint" type="password" autoComplete="new-password" placeholder="كلمة السر" dir="ltr" value={newMember.password} onChange={(e) => setNewMember({ ...newMember, password: e.target.value })} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        </div>
        <p id="password-hint" className="mt-2 text-xs text-neutral-300">{passwordHint}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          {(["canBookings", "canSets", "canPricing", "canTeam", "canSettings", "canPortfolio", "canQuotations"] as const).map((key) => (
            <label key={key} className="flex items-center gap-2 text-xs text-neutral-300">
              <input
                type="checkbox"
                disabled={!actor.isOwner && !actor[key]}
                checked={newMember[key]}
                onChange={(e) => setNewMember({ ...newMember, [key]: e.target.checked })}
              />
              {PERMISSION_LABELS[key]}
            </label>
          ))}
        </div>
        <button onClick={handleAdd} className="mt-4 rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500">
          {busy ? "جاري الحفظ…" : "إضافة العضو"}
        </button>
        {error && <p role="alert" className="mt-3 text-sm text-red-400">{error}</p>}
        {notice && <p role="status" className="mt-3 text-sm text-green-400">{notice}</p>}
      </fieldset>
    </div>
  );
}

function resizeToDataUrl(file: File, maxWidth: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function SettingsTab({ settings }: { settings: SettingsRow }) {
  const router = useRouter();
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [newPostUrl, setNewPostUrl] = useState("");

  async function handleSave() {
    setSaving(true);
    await updateSettings({
      whatsappNumber: draft.whatsappNumber,
      address: draft.address,
      transferNumber: draft.transferNumber,
      instagramUrl: draft.instagramUrl || null,
      facebookUrl: draft.facebookUrl || null,
      tiktokUrl: draft.tiktokUrl || null,
    });
    setSaving(false);
    setSavedMsg("اتحفظ ✓");
    setTimeout(() => setSavedMsg(""), 2000);
    router.refresh();
  }

  async function handleAddPost() {
    if (!newPostUrl.trim()) return;
    const next = [...draft.instagramPosts, newPostUrl.trim()];
    setDraft({ ...draft, instagramPosts: next });
    setNewPostUrl("");
    await updateInstagramPosts(next);
    router.refresh();
  }

  async function handleRemovePost(url: string) {
    const next = draft.instagramPosts.filter((p) => p !== url);
    setDraft({ ...draft, instagramPosts: next });
    await updateInstagramPosts(next);
    router.refresh();
  }

  async function handleAddHeroImage(file: File) {
    const dataUrl = await resizeToDataUrl(file, 1400);
    const next = [...draft.heroImages, dataUrl];
    setDraft({ ...draft, heroImages: next });
    await updateHeroImages(next);
    router.refresh();
  }

  async function handleRemoveHeroImage(img: string) {
    const next = draft.heroImages.filter((i) => i !== img);
    setDraft({ ...draft, heroImages: next });
    await updateHeroImages(next);
    router.refresh();
  }

  async function handleSaveHeroVideo() {
    await updateHeroVideo(draft.heroVideoUrl || null);
    router.refresh();
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-black tracking-tight text-xl text-neutral-50">الإعدادات العامة</h2>
        <button onClick={handleSave} disabled={saving} className="rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500 disabled:opacity-50">
          {saving ? "جاري الحفظ..." : "حفظ التعديلات"} {savedMsg}
        </button>
      </div>

      <div className="space-y-5">
        <div>
          <label className="mb-1 block text-xs text-neutral-500">رقم الواتساب (بيظهر للعملاء، بالشكل 01xxxxxxxxx)</label>
          <input
            dir="ltr"
            value={draft.whatsappNumber}
            onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })}
            className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-neutral-500">رقم التحويل (فودافون كاش / InstaPay)</label>
          <input
            dir="ltr"
            value={draft.transferNumber}
            onChange={(e) => setDraft({ ...draft, transferNumber: e.target.value })}
            className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-neutral-500">العنوان</label>
          <input
            value={draft.address}
            onChange={(e) => setDraft({ ...draft, address: e.target.value })}
            className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
          />
        </div>

        <div className="rounded-sm border border-dashed border-neutral-700 p-4">
          <p className="mb-3 font-semibold text-neutral-50">روابط السوشيال ميديا</p>
          <p className="mb-3 text-[11px] text-neutral-500">
            سيب أي حقل فاضي عشان الأيقونة بتاعته تختفي من الموقع تلقائيًا.
          </p>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-neutral-500">انستجرام</label>
              <input
                dir="ltr"
                placeholder="https://instagram.com/..."
                value={draft.instagramUrl ?? ""}
                onChange={(e) => setDraft({ ...draft, instagramUrl: e.target.value })}
                className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-neutral-500">فيسبوك</label>
              <input
                dir="ltr"
                placeholder="https://facebook.com/..."
                value={draft.facebookUrl ?? ""}
                onChange={(e) => setDraft({ ...draft, facebookUrl: e.target.value })}
                className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-neutral-500">تيك توك</label>
              <input
                dir="ltr"
                placeholder="https://tiktok.com/@..."
                value={draft.tiktokUrl ?? ""}
                onChange={(e) => setDraft({ ...draft, tiktokUrl: e.target.value })}
                className="w-full rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
              />
            </div>
          </div>
        </div>

        <div className="rounded-sm border border-dashed border-neutral-700 p-4">
          <p className="mb-3 font-semibold text-neutral-50">بوستات انستجرام مختارة للعرض في الموقع</p>
          <p className="mb-3 text-[11px] text-neutral-500">
            انسخ لينك أي بوست من انستجرام (Copy Link) والصقه هنا.
          </p>
          <div className="mb-3 flex gap-2">
            <input
              dir="ltr"
              placeholder="https://www.instagram.com/p/..."
              value={newPostUrl}
              onChange={(e) => setNewPostUrl(e.target.value)}
              className="flex-1 rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
            />
            <button onClick={handleAddPost} className="rounded-sm border border-orange-500 px-4 py-2 text-xs font-semibold text-orange-400 hover:bg-orange-600 hover:text-white">
              + إضافة
            </button>
          </div>
          <div className="space-y-2">
            {draft.instagramPosts.map((url) => (
              <div key={url} className="flex items-center justify-between rounded-sm border border-neutral-800 p-2 text-xs">
                <span dir="ltr" className="truncate text-neutral-400">{url}</span>
                <button onClick={() => handleRemovePost(url)} className="text-neutral-500 hover:text-red-400">✕</button>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-sm border border-dashed border-neutral-700 p-4">
          <p className="mb-3 font-semibold text-neutral-50">صور/فيديو الصفحة الرئيسية (الهيرو)</p>
          <p className="mb-3 text-[11px] text-neutral-500">
            لو حطيت فيديو، هو اللي هيبان بدل شبكة الصور تلقائيًا. سيب رابط الفيديو فاضي عشان ترجع للصور.
          </p>

          <label className="mb-1 block text-xs text-neutral-500">لينك فيديو (MP4 مباشر، اختياري)</label>
          <div className="mb-4 flex gap-2">
            <input
              dir="ltr"
              placeholder="https://example.com/hero.mp4"
              value={draft.heroVideoUrl ?? ""}
              onChange={(e) => setDraft({ ...draft, heroVideoUrl: e.target.value })}
              className="flex-1 rounded-sm border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-100"
            />
            <button onClick={handleSaveHeroVideo} className="rounded-sm border border-orange-500 px-4 py-2 text-xs font-semibold text-orange-400 hover:bg-orange-600 hover:text-white">
              حفظ
            </button>
          </div>

          <label className="mb-2 block text-xs text-neutral-500">صور مخصصة للهيرو (اختياري — لو فاضية بتستخدم صور السيتات تلقائيًا)</label>
          <div className="flex flex-wrap gap-3">
            {draft.heroImages.map((img) => (
              <div key={img} className="relative">
                <img src={img} alt="" className="h-20 w-20 rounded-sm border border-neutral-800 object-cover" />
                <button
                  onClick={() => handleRemoveHeroImage(img)}
                  className="absolute -left-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[10px] text-white"
                >
                  ✕
                </button>
              </div>
            ))}
            <label className="flex h-20 w-20 cursor-pointer items-center justify-center rounded-sm border border-dashed border-neutral-700 text-2xl text-neutral-500 hover:border-orange-500 hover:text-orange-500">
              +
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleAddHeroImage(file);
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatsSummary() {
  const [stats, setStats] = useState<{
    totalRevenue: number;
    walletSales:number;
    confirmedDiscounts:number;
    totalBookings: number;
    topSetName: string;
    topSetCount: number;
    topCategoryName: string;
    topCategoryCount: number;
  } | null>(null);

  useEffect(() => {
    getStats().then(setStats);
  }, []);

  if (!stats) return null;

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-4">
      <div className="rounded-sm border border-neutral-800 bg-neutral-900 p-3">
        <p className="font-mono text-[11px] text-neutral-500">قيمة الحجوزات المؤكدة (ليست التحصيل)</p>
        <p className="mt-1 font-black text-lg text-orange-500">{formatEGP(stats.totalRevenue)}</p>
      </div>
      <div className="rounded-sm border border-neutral-800 bg-neutral-900 p-3"><p className="text-xs text-neutral-500">مبيعات رصيد الساعات المسجلة</p><p className="mt-1 font-black text-lg text-orange-500">{formatEGP(stats.walletSales)}</p></div>
      <div className="rounded-sm border border-neutral-800 bg-neutral-900 p-3"><p className="text-xs text-neutral-500">خصومات الحجوزات المؤكدة</p><p className="mt-1 font-black text-lg">{formatEGP(stats.confirmedDiscounts)}</p></div>
      <div className="rounded-sm border border-neutral-800 bg-neutral-900 p-3">
        <p className="font-mono text-[11px] text-neutral-500">عدد الحجوزات المؤكدة</p>
        <p className="mt-1 font-black text-lg text-neutral-50">{stats.totalBookings}</p>
      </div>
      <div className="rounded-sm border border-neutral-800 bg-neutral-900 p-3">
        <p className="font-mono text-[11px] text-neutral-500">أكتر سيت مطلوب</p>
        <p className="mt-1 text-sm text-neutral-200">{stats.topSetName} ({stats.topSetCount})</p>
      </div>
      <div className="rounded-sm border border-neutral-800 bg-neutral-900 p-3">
        <p className="font-mono text-[11px] text-neutral-500">أكتر فئة مطلوبة</p>
        <p className="mt-1 text-sm text-neutral-200">{stats.topCategoryName} ({stats.topCategoryCount})</p>
      </div>
    </div>
  );
}

type CouponRow = {
  id: string;
  code: string;
  type: string;
  value: number;
  isActive: boolean;
  usageLimit: number | null;
  usedCount: number;
};

function CouponsTab() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ code: "", type: "percent" as "percent" | "fixed", value: "", usageLimit: "", expiresAt: "" });

  function refresh() {
    getCoupons().then((data) => {
      setCoupons(data);
      setLoading(false);
    });
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleAdd() {
    if (!form.code.trim() || !form.value) return;
    await addCoupon({
      code: form.code,
      type: form.type,
      value: Number(form.value),
      usageLimit: form.usageLimit ? Number(form.usageLimit) : null,
      expiresAt: form.expiresAt || null,
    });
    setForm({ code: "", type: "percent", value: "", usageLimit: "", expiresAt: "" });
    refresh();
  }

  async function handleToggle(id: string, isActive: boolean) {
    await toggleCoupon(id, isActive);
    refresh();
  }

  async function handleDelete(id: string) {
    await deleteCoupon(id);
    refresh();
  }

  return (
    <div>
      <h2 className="mb-4 font-black tracking-tight text-xl text-neutral-50">الكوبونات</h2>

      {loading ? (
        <p className="text-sm text-neutral-500">جاري التحميل...</p>
      ) : (
        <div className="space-y-2">
          {coupons.length === 0 && <p className="text-sm text-neutral-500">مفيش كوبونات لسه.</p>}
          {coupons.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-sm border border-neutral-800 bg-neutral-900 p-3 text-sm">
              <div>
                <span dir="ltr" className="font-mono font-semibold text-neutral-100">{c.code}</span>
                <span className="mx-2 text-neutral-600">·</span>
                <span className="text-neutral-400">
                  {c.type === "percent" ? `${c.value}%` : formatEGP(c.value)} خصم
                </span>
                <span className="mx-2 text-neutral-600">·</span>
                <span className="text-neutral-500">استخدم {c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</span>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1 text-xs text-neutral-400">
                  <input type="checkbox" checked={c.isActive} onChange={(e) => handleToggle(c.id, e.target.checked)} />
                  فعّال
                </label>
                <button onClick={() => handleDelete(c.id)} className="text-xs text-neutral-500 hover:text-red-400">
                  تعطيل
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 rounded-sm border border-dashed border-neutral-700 p-4">
        <p className="mb-3 font-semibold text-neutral-50">إضافة كوبون جديد</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            placeholder="الكود (مثلاً VOCK20)"
            dir="ltr"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value as "percent" | "fixed" })}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          >
            <option value="percent">نسبة مئوية %</option>
            <option value="fixed">مبلغ ثابت (جنيه)</option>
          </select>
          <input
            type="number"
            placeholder={form.type === "percent" ? "قيمة الخصم %" : "قيمة الخصم بالجنيه"}
            value={form.value}
            onChange={(e) => setForm({ ...form, value: e.target.value })}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
          <input
            type="number"
            placeholder="حد الاستخدام (اختياري)"
            value={form.usageLimit}
            onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
          <input
            type="date"
            value={form.expiresAt}
            onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
            className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
          />
        </div>
        <button onClick={handleAdd} className="mt-3 rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500">
          إضافة الكوبون
        </button>
      </div>
    </div>
  );
}

type WaitlistRow = { id: string; date: string; setId: string; customerName: string; customerPhone: string };

function WaitlistTab({ sets }: { sets: SetRow[] }) {
  const [entries, setEntries] = useState<WaitlistRow[]>([]);
  const [loading, setLoading] = useState(true);

  function refresh() {
    getWaitlist().then((data) => {
      setEntries(data);
      setLoading(false);
    });
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleRemove(id: string) {
    await removeWaitlistEntry(id);
    refresh();
  }

  return (
    <div>
      <h2 className="mb-1 font-black tracking-tight text-xl text-neutral-50">قايمة الانتظار</h2>
      <p className="mb-4 text-xs text-neutral-500">عملاء مهتمين بمواعيد كانت محجوزة بالكامل. كلّمهم واتساب لو فضى ميعاد.</p>
      {loading ? (
        <p className="text-sm text-neutral-500">جاري التحميل...</p>
      ) : entries.length === 0 ? (
        <p className="text-sm text-neutral-500">مفيش حد مسجل دلوقتي.</p>
      ) : (
        <div className="space-y-2">
          {entries.map((e) => {
            const setName = sets.find((s) => s.id === e.setId)?.name ?? "سيت محذوف";
            return (
              <div key={e.id} className="flex items-center justify-between rounded-sm border border-neutral-800 bg-neutral-900 p-3 text-sm">
                <div>
                  <span className="text-neutral-200">{e.customerName}</span>
                  <span className="mx-2 text-neutral-600">·</span>
                  <span dir="ltr" className="font-mono text-neutral-400">{e.customerPhone}</span>
                  <span className="mx-2 text-neutral-600">·</span>
                  <span className="text-neutral-400">{setName}</span>
                  <span className="mx-2 text-neutral-600">·</span>
                  <span className="font-mono text-xs text-neutral-500">{e.date.slice(0, 10)}</span>
                </div>
                <button onClick={() => handleRemove(e.id)} className="text-xs text-neutral-500 hover:text-red-400">
                  إزالة ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ManualBookingForm({
  sets,
  categories,
  onDone,
}: {
  sets: SetRow[];
  categories: CategoryRow[];
  onDone: () => void;
}) {
  const [setId, setSetId] = useState(sets[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const activeCategory = categories.find((c) => c.id === categoryId);
  const [tierHours, setTierHours] = useState(activeCategory?.tiers[0]?.hours ?? 1);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit() {
    if (!setId || !categoryId || !customerName || !customerPhone || !date) {
      setError("املأ كل الحقول الأساسية");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const result=await createBookingAdmin({
        setId,
        categoryId,
        tierHours,
        customerName,
        customerPhone,
        customerEmail,
        date,
        startTime,
        notes: notes || undefined,
      });
      if ("error" in result) { setError(result.error); return; }
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "حصل خطأ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="my-4 rounded-sm border border-dashed border-orange-500/50 bg-neutral-900 p-4">
      <p className="mb-3 font-semibold text-neutral-50">تسجيل حجز يدوي (مؤكد فورًا) — بنسيب ساعة تجهيز بين الحجوزات بدون تكلفة</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <select value={setId} onChange={(e) => setSetId(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100">
          {sets.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            const cat = categories.find((c) => c.id === e.target.value);
            setTierHours(cat?.tiers[0]?.hours ?? 1);
          }}
          className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select value={tierHours} onChange={(e) => setTierHours(Number(e.target.value))} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100">
          {activeCategory?.tiers.filter(t=>t.hours<=24&&!(activeCategory.key==="location"&&t.hours>=20)).map((t) => (
            <option key={t.id} value={t.hours}>{t.hours} {hoursLabel(t.hours)} — {formatEGP(t.price)}</option>
          ))}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input placeholder="اسم العميل" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input dir="ltr" placeholder="01xxxxxxxxx" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input dir="ltr" placeholder="الإيميل (اختياري)" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input placeholder="ملاحظات (اختياري)" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 sm:col-span-2" />
      </div>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
      <button onClick={handleSubmit} disabled={saving} className="mt-3 rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500 disabled:opacity-50">
        {saving ? "جاري الحفظ..." : "تسجيل الحجز"}
      </button>
    </div>
  );
}
