"use client";
import {useEffect,useState} from "react";
import type {Locale} from "@/lib/i18n";
import {loadConversionReport} from "@/lib/conversion-actions";
import {conversionRate,type ConversionRow} from "@/lib/conversion-policy";
import {formatEGP} from "@/lib/types";

const sources:Record<string,string>={facebook:"Facebook",instagram:"Instagram",google:"Google",tiktok:"TikTok",whatsapp:"WhatsApp",direct:"Direct",other:"Other"};
const channels:Record<string,[string,string]>={paid:["مدفوع","Paid"],organic:["عضوي","Organic"],social:["سوشيال غير مصنف كمدفوع","Social (not tagged paid)"],messaging:["مراسلة","Messaging"],referral:["إحالة","Referral"],direct:["مباشر","Direct"],unclassified:["غير مصنف","Unclassified"]};
const entries:Record<string,[string,string]>={home:["الرئيسية","Home"],services:["صفحة خدمة","Service page"],pricing:["الأسعار","Pricing"],sets:["السيتات","Studio sets"],portfolio:["البورتفوليو","Portfolio"],booking:["الحجز","Booking"],assistant:["مساعد الاستوديو","Studio assistant"],unknown:["غير محدد","Unknown"]};
type Summary={visits:number;submittedVisits:number;confirmedVisits:number;bookings:number;confirmed:number;confirmedValue:number};
function groupRows(rows:ConversionRow[],key:(r:ConversionRow)=>string){
 const groups=new Map<string,Summary>();
 for(const r of rows){const k=key(r),m=groups.get(k)??{visits:0,submittedVisits:0,confirmedVisits:0,bookings:0,confirmed:0,confirmedValue:0};for(const field of Object.keys(m) as (keyof Summary)[])m[field]+=r[field];groups.set(k,m);}
 return [...groups].sort((a,b)=>b[1].visits-a[1].visits||a[0].localeCompare(b[0]));
}
function label(values:Record<string,[string,string]>,key:string,ar:boolean){return values[key]?.[ar?0:1]??(ar?"غير مصنف":"Unclassified");}
function CampaignLinks({ar}:{ar:boolean}){
 const [source,setSource]=useState("instagram"),[medium,setMedium]=useState("paid_social"),[path,setPath]=useState("/");
 const [copied,setCopied]=useState(false);
 const paths=[["/",ar?"الرئيسية":"Home"],["/pricing",ar?"الأسعار":"Pricing"],["/portfolio",ar?"البورتفوليو":"Portfolio"],["/assistant",ar?"مساعد اختيار الباقة":"Package assistant"],["/services/podcast-studio-cairo",ar?"البودكاست":"Podcast (Arabic)"],["/services/reels-studio-cairo",ar?"الريلز":"Reels (Arabic)"],["/services/studio-rental-cairo",ar?"تأجير الاستوديو":"Rental (Arabic)"],["/services/photography-studio-cairo",ar?"التصوير الفوتوغرافي":"Photography (Arabic)"]];
 const link="https://vockstudio.com"+path+"?"+new URLSearchParams({utm_source:source,utm_medium:medium}).toString();
 useEffect(()=>setCopied(false),[link]);
 return <section className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 space-y-3">
 <h3 className="font-bold text-lg">{ar?"روابط تتبع الحملات":"Campaign link builder"}</h3>
 <p className="text-xs text-neutral-400">{ar?"استخدم الرابط في إعلان أو منشور أو رسالة. نخزن تصنيف المصدر والقناة فقط، وليس اسم العميل أو معرّف الإعلان. القياس بعد موافقة الزائر.":"Use the link in an ad, post or message. Only coarse source and channel are retained; no customer or ad click ID is stored. Measurement requires opt-in."}</p>
 <div className="grid gap-3 sm:grid-cols-3">
 <label className="text-xs">{ar?"المصدر":"Source"}<select value={source} onChange={e=>setSource(e.target.value)} className="mt-1 block w-full rounded border border-neutral-700 bg-neutral-950 p-2">{["instagram","facebook","google","tiktok","whatsapp"].map(x=><option key={x} value={x}>{sources[x]}</option>)}</select></label>
 <label className="text-xs">{ar?"نوع الزيارة":"Channel"}<select value={medium} onChange={e=>setMedium(e.target.value)} className="mt-1 block w-full rounded border border-neutral-700 bg-neutral-950 p-2">{[["paid_social",ar?"إعلان سوشيال":"Paid social"],["cpc",ar?"إعلان بحث":"Paid search"],["organic_social",ar?"منشور عضوي":"Organic social"],["organic",ar?"عضوي":"Organic"],["messaging",ar?"رسالة":"Messaging"],["referral",ar?"إحالة":"Referral"]].map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
 <label className="text-xs">{ar?"صفحة الدخول":"Landing page"}<select value={path} onChange={e=>setPath(e.target.value)} className="mt-1 block w-full rounded border border-neutral-700 bg-neutral-950 p-2">{paths.map(([url,name])=><option key={url} value={url}>{name}</option>)}</select></label>
 </div>
 <div className="flex flex-wrap gap-2"><input readOnly dir="ltr" aria-label={ar?"رابط الحملة":"Campaign link"} value={link} onFocus={e=>e.target.select()} className="min-w-0 grow rounded border border-neutral-700 bg-neutral-950 p-2 font-mono text-xs"/><button className="btn-secondary" onClick={()=>navigator.clipboard?.writeText(link).then(()=>setCopied(true)).catch(()=>{})} type="button">{ar?(copied?"تم النسخ":"نسخ الرابط"):(copied?"Copied":"Copy link")}</button></div>
 </section>;
}
export default function ConversionDashboard({locale}:{locale:Locale}){
 const ar=locale==="ar",[days,setDays]=useState(30),[revision,setRevision]=useState(0),[rows,setRows]=useState<ConversionRow[]|null>(null),[error,setError]=useState(false);
 useEffect(()=>{let live=true;setRows(null);setError(false);loadConversionReport(days).then(r=>{if(live)setRows(r)}).catch(()=>{if(live)setError(true)});return()=>{live=false}},[days,revision]);
 const sum=(k:Exclude<keyof ConversionRow,"source"|"channel"|"entry">)=>rows?.reduce((a,r)=>a+r[k],0)??0;
 const visits=sum("visits"),confirmedVisits=sum("confirmedVisits");
 const metrics:[string,string,string|number][]=[
 ["visits",ar?"جلسات وافقت على القياس":"Measured visits",visits],
 ["submitted",ar?"جلسات قدّمت طلب حجز":"Visits with a booking",sum("submittedVisits")],
 ["confirmed",ar?"حجوزات مؤكدة":"Confirmed bookings",sum("confirmed")],
 ["rate",ar?"نسبة التحويل المؤكد":"Confirmed conversion",visits?conversionRate(confirmedVisits,visits)+"%":"—"],
 ["pending",ar?"حجوزات قيد الدفع أو المراجعة":"Pending bookings",sum("pending")],
 ["cancelled",ar?"حجوزات ملغاة غير مؤرشفة":"Non-archived cancelled bookings",sum("cancelled")],
 ["value",ar?"قيمة الحجوزات المؤكدة (ليست تحصيلًا)":"Confirmed booking value (not cash collected)",formatEGP(sum("confirmedValue"),locale)],
 ];
 const stages:[string,string,number][]=[
 ["portfolio",ar?"زارت البورتفوليو":"Portfolio visited",sum("portfolio")],
 ["services",ar?"زارت صفحة خدمة":"Service page visited",sum("services")],
 ["packages",ar?"اختارت باقة":"Package selected",sum("packages")],
 ["videos",ar?"طلبت تشغيل فيديو":"Video play requested",sum("videos")],
 ["whatsapp",ar?"ضغطت واتساب":"WhatsApp clicked",sum("whatsapp")],
 ["quotes",ar?"اهتمام بعرض سعر":"Quotation interest",sum("quotes")],
 ["opened",ar?"فتحت الحجز":"Booking opened",sum("opened")],
 ["submittedVisits",ar?"قدّمت حجز":"Booking submitted",sum("submittedVisits")],
 ["receipts",ar?"لديها إثبات دفع":"Receipt attached",sum("receipts")],
 ["confirmedVisits",ar?"لديها حجز مؤكد":"Booking confirmed",confirmedVisits],
 ];
 const assistant:[string,string,number][]=[
 ["visits",ar?"فتحت المساعد":"Assistant visited",sum("assistantVisits")],
 ["results",ar?"استلمت نتيجة ترشيح":"Guided request completed",sum("assistantResults")],
 ["booking-clicks",ar?"ضغطت على مسار الحجز":"Booking clicked",sum("assistantBookingClicks")],
 ["quote-clicks",ar?"ضغطت للتواصل أو عرض سعر":"Team contact or quote clicked",sum("assistantQuoteClicks")],
 ["confirmed-visits",ar?"زارت المساعد ولديها حجز مؤكد":"Assistant visits with confirmed booking",sum("assistantConfirmedVisits")]
 ];
 const sourceGroups=groupRows(rows??[],r=>r.source+"|"+r.channel),entryGroups=groupRows(rows??[],r=>r.entry);
 const table=(title:string,groups:[string,Summary][],source:boolean)=><section className="space-y-2"><h3 className="text-lg font-bold">{title}</h3><div className="overflow-x-auto rounded-lg border border-neutral-800"><table className="w-full min-w-[660px] text-sm"><thead className="bg-neutral-900 text-neutral-400"><tr>{(ar?[source?"المصدر / القناة":"صفحة الدخول","الزيارات","جلسات قدمت حجز","الحجوزات المؤكدة","نسبة التحويل","قيمة مؤكدة"]:[source?"Source / channel":"Entry page","Visits","Visits with booking","Confirmed bookings","Conversion","Confirmed value"]).map(x=><th className="p-3 text-start" key={x}>{x}</th>)}</tr></thead><tbody>{groups.map(([key,r])=>{
 const [origin,channel]=key.split("|");
 const name=source?(ar&&origin==="direct"?"مباشر / غير محدد":ar&&origin==="other"?"أخرى":sources[origin]??"Other"):label(entries,key,ar);
 return <tr key={key} className="border-t border-neutral-800"><td className="p-3">{name}{source&&<span className="block text-xs text-neutral-400">{label(channels,channel,ar)}</span>}</td><td className="p-3">{r.visits}</td><td className="p-3">{r.submittedVisits}</td><td className="p-3">{r.confirmed}</td><td className="p-3">{r.visits?conversionRate(r.confirmedVisits,r.visits)+"%":"—"}</td><td className="p-3">{formatEGP(r.confirmedValue,locale)}</td></tr>;
 })}</tbody></table>{!groups.length&&<p className="p-4 text-sm text-neutral-400">{ar?"لا توجد زيارات مقاسة في الفترة دي بعد.":"No measured visits in this period yet."}</p>}</div></section>;
 return <section className="space-y-5">
 <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="portfolio-display text-2xl">{ar?"تحويلات الموقع":"Website conversions"}</h2>
 <div className="flex gap-2"><select aria-label={ar?"الفترة":"Period"} value={days} onChange={e=>setDays(Number(e.target.value))} className="rounded border border-neutral-700 bg-neutral-950 px-3 py-2">{[7,30,90].map(d=><option key={d} value={d}>{ar?"آخر "+d+" يوم":"Last "+d+" days"}</option>)}</select><button className="btn-secondary" type="button" onClick={()=>setRevision(r=>r+1)}>{ar?"تحديث":"Refresh"}</button></div></header>
 <p className="text-xs leading-relaxed text-neutral-400">{ar?"النتائج تخص جلسات وافقت على القياس، وليست كل الزوار. المصدر والقناة عند أول تسجيل؛ الزيارات القديمة قد تكون غير مصنفة. الضغط على واتساب أو عرض السعر لا يعني إرسال رسالة أو تأكيد حجز. المؤكد حسب الحالة الفعلية الحالية، دون الحجوزات اليدوية أو المؤرشفة.":"Counts opted-in sessions, not all visitors. Source and channel reflect first recorded touch; older sessions may be unclassified. WhatsApp and quotation clicks do not mean a message or booking was sent. Confirmation uses current booking status, excluding manual and archived bookings."}</p>
 {error?<p role="alert" className="text-orange-300">{ar?"تعذر تحميل التحليلات. حاول مرة أخرى.":"Analytics unavailable. Please retry."}</p>:!rows?<p role="status">{ar?"جاري التحميل…":"Loading…"}</p>:<>
 <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{metrics.map(([id,title,value])=><div key={id} className="rounded-lg border border-neutral-800 bg-neutral-900 p-4"><p className="text-xs text-neutral-400">{title}</p><p data-testid={"conversion-"+id} className="mt-2 break-words font-mono text-2xl text-orange-300">{value}</p></div>)}</div>
 <section className="rounded-lg border border-neutral-800 p-4 space-y-3"><h3 className="text-lg font-bold">{ar?"رحلة العميل — الجلسات التي وصلت لكل مرحلة":"Customer journey — sessions reaching each milestone"}</h3><p className="text-xs text-neutral-400">{ar?"المراحل مستقلة وقد يتخطى العميل بعضها؛ النسب من نفس مجموعة الزيارات، وليست خطوات متسلسلة إلزامية.":"Milestones are independent; customers may skip steps. All rates share the visit cohort denominator."}</p>
 {stages.map(([key,title,n])=><div key={key}><div className="flex justify-between gap-3 text-sm"><span>{title}</span><span data-testid={"conversion-stage-"+key} className="font-mono text-orange-300">{n}{visits?" / "+visits+" ("+conversionRate(n,visits)+"%)":""}</span></div><div className="mt-1 h-2 overflow-hidden rounded bg-neutral-800"><div className="h-full rounded bg-orange-500" style={{width:Math.min(100,conversionRate(n,visits))+"%"}}/></div></div>)}</section>
 <section className="rounded-lg border border-neutral-800 p-4 space-y-3"><h3 className="text-lg font-bold">{ar?"أداء مساعد المبيعات":"Sales assistant performance"}</h3><p className="text-xs text-neutral-400">{ar?"جلسات وافقت على القياس فقط؛ النقر لا يعني إرسال طلب أو رسالة. الحجز المؤكد مرتبط بنفس الجلسة وليس دليلًا أن المساعد تسبب فيه.":"Opt-in sessions only; a click is not a sent request or message. Confirmed bookings are linked to the same session, not proof of causation."}</p><div className="grid grid-cols-2 gap-3 md:grid-cols-3">{assistant.map(([key,title,n])=><div key={key} className="rounded-lg bg-neutral-900 p-3"><p className="text-xs text-neutral-400">{title}</p><p data-testid={"assistant-"+key} className="mt-2 font-mono text-xl text-orange-300">{n}</p></div>)}</div></section>
 {table(ar?"الأداء حسب المصدر والقناة":"Performance by source and channel",sourceGroups,true)}
 {table(ar?"الأداء حسب صفحة الدخول":"Performance by entry page",entryGroups,false)}
 </>}
 <CampaignLinks ar={ar}/>
 </section>;
}
