"use client";
import BookingSlotPreview from "./BookingSlotPreview";
import StudioHealth from "./StudioHealth";
import {listReelCountOffers} from "@/lib/reel-count-admin";
import AdminShell from "./AdminShell";
import AdminOverview from "./AdminOverview";
import {ExecutiveReport,AdminActivity} from "./AdminExecutive";
import ClientWorkspace from "./ClientWorkspace";
import {dashboardSection,type AdminSection} from "../lib/admin-navigation";
import {StudioBoard} from "./StudioBoard";
import StudioAgenda from "./StudioAgenda";

import { memberError, passwordHint } from "../lib/team-validation";
import { useState, useEffect, useRef } from "react";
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
  setCancelledBookingArchive,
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
} from "@/lib/admin-actions";

const HeroControlPanel=dynamic(()=>import("./HeroControlPanel"));
const InstagramShowcaseManager=dynamic(()=>import("./InstagramShowcaseManager"));
const PortfolioManager = dynamic(() => import("./PortfolioManager"));
const ConversionDashboard=dynamic(()=>import("./ConversionDashboard"));
const HoursWalletPanel=dynamic(()=>import("./HoursWalletPanel"));

type BookingRow = {
  conflict?: string;
  whatsappState?:string;
  whatsappLabel?:string;
  requestState?:"deposit"|"review"|"expired"|"overdue_review"|null;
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
  reelCount?:number|null;
  reelPackageName?:string|null;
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
  confirmed: { label: "مؤكد", cls: "text-green-400" },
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
  initialSection,initialBookingId,initialClientSearch,initialTask,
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
  initialSection?: string;initialBookingId?:string;initialClientSearch?:string;initialTask?:string;
  locale: Locale;
}) {
  const ar = locale === "ar";
  const [selectedTab, setTab] = useState<AdminSection>(()=>dashboardSection(user,initialSection));
  const [bookingOptions,setBookingOptions]=useState<{manual?:boolean;status?:string;search?:string;bookingId?:string}>({bookingId:initialBookingId,status:initialTask==="review"?"pending_verification":initialTask==="deposit"?"pending_deposit":undefined});
  const [clientSearch,setClientSearch]=useState(initialClientSearch??"");
  const [task,setTask]=useState(initialTask??"");
  useEffect(()=>{
    setTab(dashboardSection(user,initialSection));setBookingOptions({bookingId:initialBookingId,status:initialTask==="review"?"pending_verification":initialTask==="deposit"?"pending_deposit":undefined});setClientSearch(initialClientSearch??"");setTask(initialTask??"");
  },[initialSection,initialBookingId,initialClientSearch,initialTask]);
  const tab=dashboardSection(user,selectedTab);
  useEffect(()=>{
    function restore(){setTab(dashboardSection(user,new URLSearchParams(window.location.search).get("section")??undefined));setBookingOptions({});setClientSearch("");setTask("")}
    window.addEventListener("popstate",restore);return()=>window.removeEventListener("popstate",restore);
  },[user]);
  function navigate(section:AdminSection,options?:{manual?:boolean;status?:string;search?:string;task?:string}){
    const target=dashboardSection(user,section);
    setTab(target);
    setTask(options?.task??"");
    setBookingOptions(target==="bookings"?options??{}:{});
    setClientSearch(target==="crm"?options?.search??"":"");
    const url=new URL(window.location.href);
    url.searchParams.delete("booking");url.searchParams.delete("clientBooking");url.searchParams.delete("task");
    if(target==="overview")url.searchParams.delete("section");else url.searchParams.set("section",target);
    // Preserve the preview-share parameter and browser Back/Forward.
    if(url.href!==window.location.href)window.history.pushState(null,"",url);
    window.scrollTo({top:0,behavior:"auto"});
  }
  return (
    <AdminShell user={user} locale={locale} active={tab} onNavigate={navigate}>
      {tab==="overview"&&<AdminOverview user={user} locale={locale} onNavigate={navigate}/>}
      {tab==="finance"&&user.canBookings&&<AdminOverview user={user} locale={locale} onNavigate={navigate} finance outstanding={task==="unpaid"}/>}
      {tab==="reports"&&user.isOwner&&user.canBookings&&<ExecutiveReport locale={locale}/>}
      {tab==="activity"&&user.isOwner&&<AdminActivity locale={locale}/>}
      {tab==="crm"&&user.canBookings&&<ClientWorkspace key={"crm-"+clientSearch+"-"+task} locale={locale} initialSearch={clientSearch} followOnly={task==="follow"}/>}
      {tab === "bookings" && <BookingsTab initialBookings={initialBookings} initialTotal={initialBookingTotal} sets={initialSets} categories={initialCategories} options={bookingOptions} isOwner={user.isOwner} />}
      {tab==="health"&&user.isOwner&&<StudioHealth/>}
      {tab==="agenda"&&user.canBookings&&<StudioAgenda ar={ar}/>}
      {["jobs","links","stories"].includes(tab)&&<StudioBoard key={tab+"-"+task} mode={tab} initialDue={task==="due"}/>}
      {tab==="hours"&&user.canBookings&&<HoursWalletPanel key={"hours-"+task} initialExpiring={task==="expiry"} sets={initialSets} tiers={initialCategories.find(c=>c.key==="location")?.tiers.filter(t=>t.hours>=20)??[]} canManage={user.canPricing||user.isOwner} isOwner={user.isOwner} canQuotes={user.canQuotations||user.isOwner}/>}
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
    </AdminShell>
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
  return <SettingsTab settings={settings} locale={locale} />;
}

function BookingsTab({ initialBookings,initialTotal, sets, categories,options,isOwner }: {isOwner:boolean; initialBookings: BookingRow[];initialTotal:number; sets: SetRow[]; categories: CategoryRow[];options:{manual?:boolean;status?:string;search?:string;bookingId?:string} }) {
  const router = useRouter();
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [showManualForm, setShowManualForm] = useState(!!options.manual);
  const [manageId,setManageId]=useState<string|null>(options.bookingId??null);
  const [archiving,setArchiving]=useState<string|null>(null);
  const [waConsent,setWaConsent]=useState<Record<string,string>>({});
  const [statsRevision,setStatsRevision]=useState(0);
  const requestSequence=useRef(0);
  const [bookings,setBookings]=useState(initialBookings),[total,setTotal]=useState(initialTotal),[page,setPage]=useState(1),[search,setSearch]=useState(""),[status,setStatus]=useState(""),[loading,setLoading]=useState(false),[query,setQuery]=useState("");
  async function load(p=page,q=query,st=status){
    const seq=++requestSequence.current;setLoading(true);
    try{
      let r=await loadBookingPage(p,q,st);
      const last=Math.max(1,Math.ceil(r.total/r.pageSize));
      if(p>last&&seq===requestSequence.current)r=await loadBookingPage(last,q,st);
      if(seq===requestSequence.current){setBookings(r.rows);setTotal(r.total);setPage(r.page);setQuery(q);setStatus(st);}
    }catch{if(seq===requestSequence.current)window.alert("تعذر تحميل الحجوزات");}
    finally{if(seq===requestSequence.current)setLoading(false);}
  }
  // Always refresh on entry, including after sales made in the wallet or quotation sections.
  useEffect(()=>{
    if(options.bookingId){setSearch(options.bookingId);void load(1,options.bookingId,"");setManageId(options.bookingId)}
    else {setSearch("");void load(1,"",options.status??"")}
    return()=>{requestSequence.current++};
  },[options.status,options.bookingId]);
  useEffect(()=>{if(options.manual)setShowManualForm(true)},[options.manual]);
  function refreshAfterChange(p=page,q=query,st=status){
    setStatsRevision(v=>v+1);void load(p,q,st);router.refresh();
  }

  async function confirm(id:string){
    const request=bookings.find(b=>b.id===id);
    if((request?.requestState==="expired"||request?.requestState==="overdue_review")&&!window.confirm("الطلب تجاوز المهلة أو بدأ موعده. راجع الإيصال والموعد مع العميل قبل التأكيد. هل تريد المتابعة؟"))return;
    try{const result=await confirmBooking(id,!!waConsent[id],waConsent[id]);if(result.error){window.alert(result.error);return;}if("whatsapp" in result&&result.whatsapp==="not_sent")window.alert("تم تأكيد الحجز، لكن لم يتم إرسال الواتساب. راجع مركز الرسائل.");refreshAfterChange();}
    catch{window.alert("تعذر تأكيد الحجز. راجع المواعيد وحالة الحجز.");}
  }

  async function handleDelete(id:string,customerName:string){
    if(!window.confirm(`إلغاء حجز "${customerName}" وتحرير الموعد؟ السجل هيفضل محفوظ. راجع أي مبالغ مدفوعة قبل الإلغاء.`))return;
    try{const res=await deleteBooking(id);if(res.error){window.alert(res.error);return;}refreshAfterChange();}
    catch{window.alert("تعذر إلغاء الحجز.");}
  }

  async function changeArchive(id:string,archive:boolean){
    if(archiving||loading)return;
    if(!window.confirm(archive?"مسح الحجز الملغي من القائمة ونقله للأرشيف؟ هيفضل سجل المدفوعات والساعات محفوظ، وتقدر تستعيد ظهوره.":"استعادة ظهور الحجز الملغي في القائمة؟ الحجز هيفضل ملغي والميعاد متاح."))return;
    setArchiving(id);
    try{const res=await setCancelledBookingArchive({id,archive});if("error" in res){window.alert(res.error);return;}if(manageId===id)setManageId(null);refreshAfterChange(bookings.length===1&&page>1?page-1:page);}
    catch{window.alert("تعذر تحديث الأرشيف.");}finally{setArchiving(null);}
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
        b.category.label+(b.reelCount?" · "+b.reelCount+" ريلز":""),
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-black tracking-tight text-2xl text-neutral-50">{status==="archived"?"أرشيف الحجوزات الملغية":status==="cancelled"?"الحجوزات الملغية":status==="confirmed"?"الحجوزات المؤكدة":status?"طلبات غير مؤكدة":"الحجوزات والطلبات القائمة"} ({total})</h1>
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
            setSearch("");refreshAfterChange(1,"","");
          }}
        />
      )}
      <StatsSummary key={statsRevision} revision={statsRevision}/>
      <form className="mt-5 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void load(1,search,status);}}><input className="min-w-0 flex-1 rounded border border-neutral-700 bg-neutral-950 px-3 py-2" value={search} onChange={e=>setSearch(e.target.value)} placeholder="بحث بالاسم أو الموبايل"/><select className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2" value={status} onChange={e=>{void load(1,search,e.target.value);}} disabled={loading}><option value="">الحجوزات والطلبات القائمة</option><option value="confirmed">مؤكد</option><option value="pending_deposit">انتظار العربون</option><option value="pending_verification">انتظار المراجعة</option><option value="cancelled">ملغي</option><option value="archived">أرشيف الملغية</option></select><button className="btn-secondary" disabled={loading}>بحث</button><a href="/admin/bookings/export" className="btn-secondary">تصدير السجل الكامل (بما فيه الأرشيف)</a></form>
      {stalePending.length > 0 && (
        <div className="mt-4 rounded-sm border border-orange-500/50 bg-orange-500/10 p-3 text-sm text-orange-300">
          ⚠️ فيه {stalePending.length} حجز مستني مراجعتك من أكتر من ساعتين. راجعهم بأسرع وقت.
        </div>
      )}
      <p className="mt-5 text-xs text-neutral-500">{status==="archived"?"الأرشيف: الحجوزات هنا ما زالت ملغية. إعادتها للقائمة لا تعيد تأكيدها أو تقفل الميعاد.":"راجع صورة إثبات التحويل ثم اضغط تأكيد. الحجوزات الملغية والمؤرشفة لا تظهر في القائمة العادية؛ استخدم الفلتر لمراجعتها."}</p>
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
              <th className="py-2 pr-2">واتساب</th>
              <th className="py-2 pr-2"></th>
            </tr>
          </thead>
          <tbody>
            {bookings.length === 0 && (
              <tr><td colSpan={9} className="py-8 text-center text-neutral-500">مفيش حجوزات لسه.</td></tr>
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
                  <td className="py-2 pr-2 text-neutral-400">{b.category.label} · {b.reelCount?b.reelCount+" ريلز · ":""}{b.tierHours}س</td>
                  <td className="py-2 pr-2 font-mono text-xs text-neutral-400">{b.date.slice(0, 10)} — {b.startTime}</td>
                  <td className="py-2 pr-2">{b.status==="cancelled"?<span title="العربون المطلوب سابقًا؛ لا يعتبر مبلغًا مستحقًا" className="text-neutral-500">—</span>:formatEGP(b.depositAmount)}</td>
                  <td className="py-2 pr-2">
                    {b.paymentProofUrl ? (
                      <button type="button" onClick={() => setLightbox(b.paymentProofUrl)} className="rounded-sm border border-neutral-700 px-2.5 py-1 text-xs text-orange-400 hover:border-orange-500">
                        عرض الإثبات
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-600">—</span>
                    )}
                  </td>
                  <td className={"py-2 pr-2 " + st.cls}><span className="va-status" data-status={b.status}>{b.requestState==="expired"?"انتهت مهلة الطلب":b.requestState==="overdue_review"?"مراجعة تحويل متأخرة":st.label}</span>{b.conflict&&<strong className="mt-1 block max-w-44 whitespace-normal text-xs text-amber-300">{b.conflict==="confirmed"?"تعارض مع حجز مؤكد أو ساعة التجهيز":b.conflict==="review"?"طلب متعارض قيد المراجعة. راجع التحويلات قبل التأكيد":"طلب تاني على نفس الفترة أو ساعة التجهيز"}</strong>}</td>
                  <td className="py-2 pr-2 min-w-[112px]">
                    {b.whatsappState&&b.whatsappState!=="not_confirmed"?<Link href={"/admin/whatsapp?booking="+encodeURIComponent(b.id)} className={"text-xs block "+(["delivered","read"].includes(b.whatsappState)?"text-green-300": ["failed","rejected","review","unknown"].includes(b.whatsappState)?"text-amber-300":"text-neutral-400")}>{b.whatsappLabel}</Link>:<span className="text-neutral-600">—</span>}
                  </td>
                  <td className="py-2 pr-2">
                    <div className="flex gap-2">
                      {["pending_deposit","pending_verification"].includes(b.status) && (<>
                        <label className="flex items-center gap-1 text-[11px] text-neutral-400"><input type="checkbox" checked={waConsent[b.id]===b.customerPhone} onChange={e=>setWaConsent(v=>({...v,[b.id]:e.target.checked?b.customerPhone:""}))}/> العميل وافق على تأكيد واتساب (لو لم يوافق أونلاين)</label>
                        <button onClick={() => confirm(b.id)} className="rounded-sm border border-orange-500 px-2.5 py-1 text-xs text-orange-400 hover:bg-orange-600 hover:text-white">
                          تأكيد
                        </button></>
                      )}
                      {b.status === "confirmed" && (
                        <a
                          href={toWhatsappLink(
                            b.customerPhone,
                            `أهلاً ${b.customerName} 👋\nحجزك في VOCK اتأكد ✅\n\nالسيت: ${b.set.name}\nالباقة: ${b.category.label} · ${b.reelCount?b.reelCount+" ريلز · ":""}${b.tierHours} ${hoursLabel(b.tierHours)}\nالميعاد: ${b.date.slice(0, 10)} — ${b.startTime}\n\nمستنينك، لو محتاج أي حاجة كلمنا هنا.`
                          )}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-sm border border-green-600 px-2.5 py-1 text-xs text-green-400 hover:bg-green-600 hover:text-white"
                        >
                          واتساب تأكيد
                        </a>
                      )}
                      {b.status==="confirmed"&&<><Link href={"/admin/whatsapp?kind=booking_confirmed&id="+b.id} className="va-link-button">تأكيد مباشر</Link><Link href={"/admin/whatsapp?kind=booking_reminder&id="+b.id} className="va-link-button">تذكير مباشر</Link></>}
                      {b.status==="cancelled"&&<Link href={"/admin/whatsapp?kind=booking_cancelled&id="+b.id} className="va-link-button">إبلاغ بالإلغاء</Link>}
                      <button onClick={() => copyRecovery(b.id)} className="rounded-sm border border-neutral-700 px-2.5 py-1 text-xs text-neutral-400">
                        نسخ رابط الحجز
                      </button>
                      <button onClick={()=>setManageId(b.id)} className="rounded-sm border border-orange-500 px-2.5 py-1 text-xs text-orange-400">{b.status==="cancelled"?"سجل الحجز":"إدارة / تعديل"}</button>
                      {isOwner&&b.status==="cancelled"&&<button type="button" disabled={!!archiving||loading} onClick={()=>void changeArchive(b.id,status!=="archived")} className="rounded-sm border border-neutral-700 px-2.5 py-1 text-xs text-neutral-300 hover:border-orange-500 hover:text-orange-400 disabled:opacity-50">{archiving===b.id?"جاري الحفظ…":status==="archived"?"استعادة للقائمة":"مسح من القائمة"}</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex justify-between items-center text-sm"><button className="btn-secondary" disabled={loading||page<=1} onClick={()=>void load(page-1)}>السابق</button><span>{page} / {Math.max(1,Math.ceil(total/50))}</span><button className="btn-secondary" disabled={loading||page*50>=total} onClick={()=>void load(page+1)}>التالي</button></div>
      {manageId&&<BookingManagementPanel key={manageId} id={manageId} sets={sets} onClose={()=>setManageId(null)} onSaved={()=>refreshAfterChange()}/>}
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
    if(!window.confirm("حذف السيت؟ السيتات المرتبطة بحجوزات محفوظة ستُخفى فقط."))return;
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
    if(!window.confirm("حذف الفئة من الأسعار؟ الفئات المرتبطة بحجوزات سابقة تُخفى فقط."))return;
    const res = await deleteCategory(id);
    if (res.mode === "archived") {
      alert("الفئة دي ليها حجوزات مسجلة عليها، فمينفعش تتمسح نهائي — تم إخفاؤها من الموقع بدل كده.");
    }
    router.refresh();
  }

  async function handleDeleteTier(tierId: string) {
    if(!window.confirm("حذف هذه الباقة من الأسعار؟ الحجوزات والأسعار المسجلة سابقًا ستظل محفوظة."))return;
    try{await deleteTier(tierId);router.refresh();}catch{window.alert("تعذر حذف الباقة. حدّث الصفحة وراجع صلاحياتك.");}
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
        <button onClick={() => onDelete(tier.id)} className="text-[11px] text-red-400 hover:text-red-300" aria-label="حذف الباقة">
          حذف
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

function SettingsTab({ settings,locale }: { settings: SettingsRow;locale:Locale }) {
  const router = useRouter();
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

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

        <InstagramShowcaseManager locale={locale}/>

        <p className="text-sm text-neutral-400">إدارة صور وفيديو وحركة الصفحة الرئيسية متاحة في تبويب «التحكم في الهيرو».</p>
      </div>
    </div>
  );
}

function StatsSummary({revision}:{revision:number}){
 const [stats,setStats]=useState<Awaited<ReturnType<typeof getStats>>|null>(null);
 const [error,setError]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let live=true;setStats(null);setError(false);
  getStats().then(r=>{if(live)setStats(r)}).catch(()=>{if(live)setError(true)});
  return()=>{live=false};
 },[revision,retry]);
 const tile=(label:string,value:string|number,accent=false)=><div key={label} className="va-metric"><p>{label}</p><strong className={accent?"text-orange-400":""}>{value}</strong></div>;
 return <section className="va-panel mt-4 space-y-3" aria-busy={!stats&&!error}>
  <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-bold">إحصائيات الحجوزات الفعلية</h2><p className="va-muted">كل الفترات · الملغية والمؤرشفة خارج الإيراد المتوقع. مبيعات الباقات في قسم رصيد الساعات.</p></div><button type="button" className="va-link-button" onClick={()=>setRetry(n=>n+1)}>تحديث</button></div>
  {error?<p role="alert" className="text-red-300">تعذر تحديث الأرقام؛ اضغط تحديث. لا يتم عرض أرقام قديمة.</p>:!stats?<p role="status" className="va-muted">جاري تحديث الإحصائيات…</p>:<>
   <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
    {tile("الحجوزات المؤكدة",stats.confirmedCount)}
    {tile("قيمة المؤكدة (ليست التحصيل)",formatEGP(stats.confirmedValue),true)}
    {tile("خصومات المؤكدة",formatEGP(stats.confirmedDiscounts))}
    {tile("طلبات غير مؤكدة",stats.pendingDeposit+stats.pendingVerification)}
   </div>
   <p className="va-muted">انتظار العربون: {stats.pendingDeposit} · انتظار المراجعة: {stats.pendingVerification} · ملغية: {stats.cancelledCount} · بالأرشيف: {stats.archivedCount}</p>
   {stats.confirmedCount>0&&<p className="va-muted">الأكثر حجزًا: {stats.topSetName} ({stats.topSetCount}) · {stats.topCategoryName} ({stats.topCategoryCount})</p>}
   {stats.cash&&<div className="border-t border-neutral-800 pt-3 space-y-2"><h3 className="font-semibold">التحصيل الفعلي للحجوزات المؤكدة</h3><div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
    {tile("المقبوض المسجل",formatEGP(stats.cash.confirmedReceived))}
    {tile("المردود المسجل",formatEGP(stats.cash.confirmedRefunded))}
    {tile("صافي التحصيل",formatEGP(stats.cash.confirmedNet),true)}
   </div><details className="text-sm"><summary className="cursor-pointer text-neutral-400">سجل تحصيل الطلبات والملغية (منفصل عن المؤكدة)</summary><p className="mt-2">صافي الطلبات غير المؤكدة: {formatEGP(stats.cash.pendingNet)} · صافي المبالغ المسجلة للملغية والمؤرشفة: {formatEGP(stats.cash.cancelledNet)}</p><p>صافي كل الحركات النقدية للحجوزات: {formatEGP(stats.cash.allNet)}</p><p className="va-muted">الإلغاء يزيل قيمة الجلسة من الحجوزات الفعلية؛ أي مبلغ مقبوض بالفعل يظل في الحساب حتى تسجيل رد فعلي. لا تشمل الأرقام مبيعات الباقات.</p></details></div>}
  </>}
 </section>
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
    if(!window.confirm("مسح الكوبون؟ لو تم استخدامه بالفعل سوف يُعطّل فقط للحفاظ على السجل."))return;
    try{const r=await deleteCoupon(id);if(r.mode==="archived")window.alert("تم تعطيل الكوبون للحفاظ على سجل استخدامه.");refresh();}catch{window.alert("تعذر حذف الكوبون.");}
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
                  حذف / تعطيل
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
  const [reelOffers,setReelOffers]=useState<Awaited<ReturnType<typeof listReelCountOffers>>>([]),[reelId,setReelId]=useState(""),[reelLoadError,setReelLoadError]=useState(false);
  const reel=activeCategory?.key==="reels"?reelOffers.find(o=>o.id===reelId&&o.active):undefined;
  useEffect(()=>{let live=true;listReelCountOffers().then(r=>{if(live)setReelOffers(r.filter(o=>o.active))}).catch(()=>{if(live)setReelLoadError(true)});return()=>{live=false}},[]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("10:00");
  const [notes, setNotes] = useState("");
  const [manualConsent,setManualConsent]=useState(false);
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
        ...(reel?{reelPackage:{id:reel.id,expectedPrice:reel.price,expectedCount:reel.reelCount}}:{}),
        customerName,
        customerPhone,
        customerEmail,
        date,
        startTime,
        notes: notes || undefined,
        whatsappConsent:manualConsent,
      });
      if ("error" in result) { setError(result.error); return; }
      if(result.whatsapp==="not_sent")window.alert("تم تسجيل الحجز، لكن تعذر إرسال رسالة التأكيد.");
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
            setCategoryId(e.target.value);setReelId("");
            const cat = categories.find((c) => c.id === e.target.value);
            setTierHours(cat?.tiers[0]?.hours ?? 1);
          }}
          className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          {categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        {activeCategory?.key==="reels"&&<label className="text-sm">نوع الباقة<select value={reelId} onChange={e=>{setReelId(e.target.value);const next=reelOffers.find(o=>o.id===e.target.value);setTierHours(next?.sessionHours??activeCategory?.tiers[0]?.hours??1)}} className="w-full rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2"><option value="">جلسة بالساعات</option>{reelOffers.map(o=><option key={o.id} value={o.id}>{o.name} · {o.reelCount} ريلز — {formatEGP(o.price)}</option>)}</select>{reelLoadError&&<small className="text-red-300">تعذر تحميل باقات العدد. افتح النموذج من جديد.</small>}</label>}
        {reel?<label className="text-sm">مدة جلسة تصوير {reel.reelCount} ريلز<input type="number" min={1} max={24} step={1} value={tierHours} onChange={e=>setTierHours(Number(e.target.value))} disabled={!!reel.sessionHours} className="w-full rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2"/><span className="text-orange-300">سعر الباقة: {formatEGP(reel.price)}</span></label>:<select value={tierHours} onChange={(e) => setTierHours(Number(e.target.value))} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100">
          {activeCategory?.tiers.filter(t=>t.hours<=24&&!(activeCategory.key==="location"&&t.hours>=20)).map((t) => (
            <option key={t.id} value={t.hours}>{t.hours} {hoursLabel(t.hours)} — {formatEGP(t.price)}</option>
          ))}
        </select>}
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input placeholder="اسم العميل" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input dir="ltr" placeholder="01xxxxxxxxx" value={customerPhone} onChange={(e) => {setCustomerPhone(e.target.value);setManualConsent(false)}} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input dir="ltr" placeholder="الإيميل (اختياري)" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100" />
        <input placeholder="ملاحظات (اختياري)" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-sm border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 sm:col-span-2" />
      </div>
      <BookingSlotPreview setId={setId} date={date} startTime={startTime} hours={tierHours} disabled={saving}/>
      <label className="mt-3 flex items-center gap-2 text-xs text-neutral-300"><input type="checkbox" checked={manualConsent} onChange={e=>setManualConsent(e.target.checked)}/> العميل وافق على استقبال رسالة تأكيد الحجز فقط عبر واتساب</label>
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
      <button onClick={handleSubmit} disabled={saving} className="mt-3 rounded-sm bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-500 disabled:opacity-50">
        {saving ? "جاري الحفظ..." : "تسجيل الحجز"}
      </button>
    </div>
  );
}




