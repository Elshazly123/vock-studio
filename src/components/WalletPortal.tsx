"use client";
import {useState,useEffect} from "react";
import {loginWalletPortal,readWalletPortal,logoutWalletPortal,linkWalletPortal,loadWalletPortalHistory} from "@/lib/wallet-portal";
import {walletState,walletServiceLabel} from "@/lib/wallet-display";
import {normalizeWalletCode,normalizeWalletPhone} from "@/lib/wallet-input";
import {formatInTimeZone} from "date-fns-tz";
type Data=Awaited<ReturnType<typeof readWalletPortal>>;
type History=Awaited<ReturnType<typeof loadWalletPortalHistory>>;
type Kind="movements"|"bookings"|"events";
const cls="mt-1 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-3 text-white";
const labels:Record<string,string>={purchase:"شراء الباقة",redeem:"حجز جلسة",restore:"استرجاع ساعات",adjust_debit:"زيادة مدة",adjust_credit:"تقليل مدة",freeze:"تجميد",resume:"إعادة تفعيل",extend:"تمديد الصلاحية",close:"إغلاق الباقة",confirmed:"مؤكد",cancelled:"ملغي"};
const date=(v:string)=>formatInTimeZone(new Date(v),"Africa/Cairo","yyyy-MM-dd");
const money=(v:number)=>v.toLocaleString("en-EG",{maximumFractionDigits:2})+" جنيه";
function displayState(w:NonNullable<Data>["wallets"][number]){
 if(w.state!=="active")return w.state==="frozen"?"مجمدة":"مغلقة";
 return ({empty:"مستهلكة",expired:"منتهية",expiring:"تنتهي قريبًا",active:"نشطة"})[walletState(w.remaining,new Date(w.expiry))];
}
function available(w:NonNullable<Data>["wallets"][number]){return w.state==="active"&&new Date(w.expiry).getTime()>Date.now()?w.remaining:0}
export default function WalletPortal({initial}:{initial:Data}){
 const [data,setData]=useState(initial),[code,setCode]=useState(""),[phone,setPhone]=useState(""),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[showCode,setShowCode]=useState(false);
 const [selected,setSelected]=useState(initial?.wallets[0]?.id??""),[linking,setLinking]=useState(false),[kind,setKind]=useState<Kind>("movements"),[page,setPage]=useState(0),[history,setHistory]=useState<History>(null),[loading,setLoading]=useState(false),[historyError,setHistoryError]=useState(false),[revision,revise]=useState(0);
 const wallet=data?.wallets.find(w=>w.id===selected)??data?.wallets[0];
 useEffect(()=>{if(!wallet){setHistory(null);return}let active=true;setLoading(true);setHistory(null);setHistoryError(false);loadWalletPortalHistory({id:wallet.id,kind,page}).then(r=>{if(active){setHistory(r);if(!r)setHistoryError(true)}}).catch(()=>{if(active)setHistoryError(true)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[wallet?.id,kind,page,revision]);
 useEffect(()=>{if(!data)return;const delay=Math.max(0,data.expiresAt-Date.now());const t=setTimeout(()=>{setData(null);setSelected("");setHistory(null);setLinking(false);setErr("انتهت جلسة الاستعلام. ادخل بالكود والموبايل من جديد.")},delay);return()=>clearTimeout(t)},[data?.expiresAt]);
 function clearInputs(){setCode("");setPhone("");setShowCode(false)}
 function select(id:string){setSelected(id);setPage(0);setKind("movements");setHistory(null)}
 async function signIn(){if(busy)return;setBusy(true);setErr("");try{
  const r=data?await linkWalletPortal(code):await loginWalletPortal({code,phone});
  if(!r.ok){setErr(r.error??"تعذر تسجيل الدخول");return}
  const d=await readWalletPortal();if(!d){setData(null);setErr("تعذر الوصول إلى الرصيد");return}
  setData(d);select(r.id??d.wallets[0].id);setLinking(false);clearInputs();revise(x=>x+1)
 }catch{setErr("تعذر تسجيل الدخول، حاول لاحقًا")}finally{setBusy(false)}}
 async function refresh(){if(busy)return;setBusy(true);setErr("");try{const d=await readWalletPortal();setData(d);if(!d){setSelected("");setLinking(false);setErr("انتهت صلاحية الجلسة أو تغير الكود.")}else if(!d.wallets.some(w=>w.id===selected))select(d.wallets[0].id);revise(x=>x+1)}catch{setErr("تعذر تحديث الرصيد")}finally{setBusy(false)}}
 async function signOut(){if(busy)return;setBusy(true);try{await logoutWalletPortal();setData(null);setSelected("");setHistory(null);setLinking(false);clearInputs();setErr("")}catch{setErr("تعذر تسجيل الخروج. حاول مرة أخرى.")}finally{setBusy(false)}}
 function credentialForm(){return <form className="card-frame rounded-2xl p-5 sm:p-7 space-y-4 print:hidden" onSubmit={e=>{e.preventDefault();void signIn()}}>
   {data&&<div className="flex items-center justify-between gap-2"><h2 className="font-bold">إضافة باقة لنفس رقم الموبايل</h2><button type="button" className="btn-secondary" onClick={()=>{setLinking(false);clearInputs();setErr("")}}>إلغاء</button></div>}
   <div><label htmlFor="wallet-code" className="block">كود الباقة</label><div className="flex gap-2 items-stretch"><input id="wallet-code" dir="ltr" className={cls} type={showCode?"text":"password"} autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={2000} value={code} onChange={e=>setCode(e.target.value)} onPaste={e=>{const parsed=normalizeWalletCode(e.clipboardData.getData("text"));if(parsed){e.preventDefault();setCode(parsed);setErr("")}}} placeholder="VK-..."/><button type="button" className="btn-secondary mt-1 shrink-0" aria-pressed={showCode} aria-controls="wallet-code" onClick={()=>setShowCode(v=>!v)}>{showCode?"إخفاء":"إظهار"}</button></div><p className="mt-2 text-xs text-neutral-400">الصق الكود أو رسالة الباقة كاملة.</p></div>
   {!data&&<label className="block">رقم الموبايل المسجل<input dir="ltr" className={cls} autoComplete="tel" inputMode="tel" required value={phone} maxLength={100} onChange={e=>setPhone(e.target.value)} onBlur={()=>{const p=normalizeWalletPhone(phone);if(p)setPhone(p)}} placeholder="01xxxxxxxxx"/></label>}
   <button className="btn-primary w-full" disabled={busy}>{busy?"جاري التحقق...":data?"إضافة الباقة":"عرض باقاتي"}</button>
   <p className="text-neutral-400 text-sm">{data?"تجمع الباقات الموثقة في نفس الجلسة دون مشاركة الأكواد.":"اطلب الكود من فريق VOCK بعد الدفع. هذه الصفحة للاستعلام فقط."}</p>
 </form>}
 return <section dir="rtl" className="space-y-5 print:text-black print:bg-white">
  <div className="flex flex-wrap justify-between items-end gap-3"><div className="space-y-2"><span dir="ltr" className="text-sm font-medium tracking-widest text-orange-400">VOCK STUDIO</span><h1 className="text-4xl sm:text-5xl font-black">رصيد ساعاتي</h1><p className="text-neutral-400">تابع باقاتك المدفوعة وحجوزاتك في مكان واحد.</p></div>{data&&<button className="btn-secondary print:hidden" onClick={()=>void signOut()} disabled={busy}>خروج آمن</button>}</div>
  {!data?credentialForm():<>
   <div className="card-frame rounded-2xl p-5 print:hidden"><div className="flex flex-wrap justify-between items-center gap-2"><div><h2 className="font-bold text-xl">أهلًا، {data.name}</h2><p className="text-xs text-neutral-400">{data.wallets.length} باقة موثقة في الجلسة</p></div><div className="flex gap-2"><button className="btn-secondary" disabled={busy} onClick={()=>void refresh()}>تحديث</button><button className="btn-primary" disabled={busy||data.wallets.length>=data.limit} onClick={()=>{setLinking(v=>!v);setErr("");clearInputs()}}>+ إضافة باقة</button></div></div>
   <div className="grid grid-cols-3 gap-2 mt-5">{["location","reels","podcast"].map(s=><div key={s} className="rounded-xl bg-neutral-950 border border-neutral-800 p-3"><p className="text-sm text-neutral-400">{walletServiceLabel(s)}</p><strong className="text-2xl text-orange-400">{data.wallets.filter(w=>w.serviceKey===s).reduce((n,w)=>n+available(w),0)}</strong><span className="text-xs text-neutral-400"> ساعة متاحة</span></div>)}</div></div>
   {linking&&credentialForm()}
   <div className="grid gap-3 sm:grid-cols-2 print:hidden">{data.wallets.map(w=><button key={w.id} type="button" aria-pressed={wallet?.id===w.id} onClick={()=>select(w.id)} className={"text-right rounded-xl border p-4 transition-colors "+(wallet?.id===w.id?"border-orange-500 bg-orange-500/10":"border-neutral-800 bg-neutral-900 hover:border-neutral-600")}><div className="flex items-center justify-between gap-2"><strong>{walletServiceLabel(w.serviceKey)} · {w.total} ساعة</strong><span className="text-xs text-orange-300">{displayState(w)}</span></div><p className="mt-2 text-xl font-bold">{available(w)} <span className="text-xs text-neutral-400">ساعة متاحة</span></p><p className="text-xs text-neutral-400 mt-1">الصلاحية: {date(w.expiry)}</p></button>)}</div>
   {wallet&&<div className="card-frame rounded-2xl p-5 sm:p-7 space-y-5" key={wallet.id}>
    <div className="flex flex-wrap justify-between items-start gap-3"><div><p className="text-sm text-orange-300">{walletServiceLabel(wallet.serviceKey)} · {displayState(wallet)}</p><h2 className="font-bold text-2xl">{wallet.label}</h2></div><button type="button" className="btn-secondary print:hidden" onClick={()=>window.print()}>طباعة كشف الباقة</button></div>
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3"><div><p className="text-neutral-400 text-sm">المتاح للحجز</p><strong className="text-4xl font-black text-orange-400">{available(wallet)}</strong></div><div><p className="text-neutral-400 text-sm">المستخدم</p><strong className="text-3xl">{wallet.total-wallet.remaining}</strong></div><div><p className="text-neutral-400 text-sm">إجمالي الباقة</p><strong className="text-3xl">{wallet.total}</strong></div></div>
    <div className="h-2.5 rounded-full bg-neutral-800 overflow-hidden"><div className="h-full bg-orange-500" style={{width:Math.min(100,available(wallet)*100/Math.max(1,wallet.total))+"%"}}/></div>
    {wallet.state==="frozen"&&<p className="text-orange-300 text-sm">الرصيد محفوظ ({wallet.remaining} ساعة)، لكن الحجز متوقف حتى إعادة التفعيل.</p>}
    {wallet.state==="closed"&&<p className="text-neutral-400 text-sm">الباقة مغلقة ولا تقبل حجوزات جديدة.</p>}
    {wallet.state==="active"&&walletState(wallet.remaining,new Date(wallet.expiry))==="expiring"&&<p className="rounded-lg border border-orange-700 bg-orange-900/15 p-3 text-orange-300">باقتك تنتهي خلال 7 أيام. تواصل مع فريق الاستوديو للتجديد.</p>}
    <div className="grid grid-cols-2 gap-4 border-t border-neutral-800 pt-4"><div><p className="text-xs text-neutral-400">تاريخ الشراء</p><p>{date(wallet.purchased)}</p></div><div><p className="text-xs text-neutral-400">الصلاحية</p><p>{date(wallet.expiry)}</p></div><div><p className="text-xs text-neutral-400">المبلغ المحصل</p><strong>{money(wallet.paidAmount)}</strong></div><div><p className="text-xs text-neutral-400">المسترد</p><strong>{money(wallet.refund)}</strong></div></div>
   </div>}
   {wallet&&<article className="card-frame rounded-2xl p-5 space-y-4"><h2 className="font-bold text-xl">سجل الباقة</h2><div className="grid grid-cols-3 gap-1 rounded-lg bg-neutral-950 p-1 print:hidden">{([["movements","حركة الساعات"],["bookings","الجلسات"],["events","حالة الباقة"]] as const).map(([k,label])=><button key={k} type="button" aria-pressed={kind===k} className={"rounded-md p-2 text-sm "+(kind===k?"bg-orange-600 text-white":"text-neutral-400")} onClick={()=>{setKind(k);setPage(0);setHistory(null)}}>{label}</button>)}</div>
    {loading?<p className="text-neutral-400" role="status">جاري تحميل السجل...</p>:historyError?<p role="alert" className="text-red-300">تعذر تحميل السجل. حدّث الصفحة أو أعد الاستعلام.</p>:!history?.rows.length?<p className="text-neutral-400">لا توجد حركات في هذا القسم.</p>:history.rows.map(r=><div key={r.id} className="flex flex-wrap justify-between items-center gap-2 border-b border-neutral-800 pb-3"><div><strong>{kind==="bookings"&&r.booking?r.booking.set.name:labels[r.kind]??r.kind}</strong><p className="text-xs text-neutral-400 mt-1">{kind==="bookings"&&r.booking?r.booking.date+" · "+r.booking.startTime:date(r.date)}</p></div>{kind==="bookings"&&r.booking?<span>{r.booking.tierHours} ساعة · {labels[r.booking.status]??r.booking.status}</span>:r.hours!==null?<span className={r.kind==="redeem"||r.kind==="adjust_debit"?"text-orange-300":"text-green-400"}>{r.kind==="redeem"||r.kind==="adjust_debit"?"−":"+"}{r.hours} ساعة</span>:null}</div>)}
    <div className="flex justify-between items-center print:hidden"><button className="btn-secondary" disabled={loading||page===0} onClick={()=>setPage(p=>p-1)}>السابق</button><span className="text-xs text-neutral-400">صفحة {page+1}</span><button className="btn-secondary" disabled={loading||!history?.more} onClick={()=>setPage(p=>p+1)}>التالي</button></div></article>}
   <p className="text-xs text-neutral-400 print:hidden">للحجز أو التجديد تواصل مع الاستوديو. تنتهي جلسة الاستعلام بعد 30 دقيقة ولا تعرض أي باقة لم تدخل كودها.</p>
  </>}
  {err&&<p role="alert" className="text-red-300">{err}</p>}
 </section>;
}
