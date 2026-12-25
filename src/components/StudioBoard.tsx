"use client";
import {useEffect,useState} from "react";
import {formatInTimeZone} from "date-fns-tz";
import {clients,jobsBoard,saveJob,saveLead,showcase,mediaBoard,linkWork,publishStory,convertQuote} from "@/lib/studio-workflow";
const fields=(f:FormData)=>Object.fromEntries(f.entries());
const stages={received:"استلام الملفات",editing:"المونتاج",review:"مراجعة العميل",changes:"التعديلات",delivered:"تم التسليم"};
type Job=Awaited<ReturnType<typeof jobsBoard>>[number];
function EditForm({id,job,run}:{id:string;job?:Omit<Job,"client">;run:(f:()=>Promise<unknown>)=>void}){
 return <form action={f=>run(()=>saveJob({...fields(f),booking:id,version:job?.version??0}))}>
 <label>المونتير<input name="editor" defaultValue={job?.editor} maxLength={100} required/></label>
 <label>ريلز<input type="number" min="0" max="999" name="reels" defaultValue={job?.reels??0}/></label>
 <label>حلقات<input type="number" min="0" max="999" name="episodes" defaultValue={job?.episodes??0}/></label>
 <label>التسليم<input type="date" name="due" required defaultValue={job?.due}/></label>
 <label>المرحلة<select name="stage" defaultValue={job?.stage}>{Object.entries(stages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 <button>حفظ المونتاج</button></form>
}
export function StudioBoard({mode,initialSearch="",initialDue=false}:{mode:string;initialSearch?:string;initialDue?:boolean}){
 const [data,set]=useState<Awaited<ReturnType<typeof clients>>>(),[jobs,setJobs]=useState<Job[]>(),[media,setMedia]=useState<Awaited<ReturnType<typeof mediaBoard>>>(),[stories,setStories]=useState<Awaited<ReturnType<typeof showcase>>>();
 const [q,search]=useState(initialSearch),[page,goto]=useState(0),[refresh,reload]=useState(0),[message,msg]=useState(""),[busy,lock]=useState(false),[filter,select]=useState(""),[loadError,setLoadError]=useState(false),[dueOnly,setDueOnly]=useState(initialDue),[jobSearch,setJobSearch]=useState("");
 useEffect(()=>{let active=true;setLoadError(false);
 (async()=>{if(mode==="crm"){const result=await clients(q,page*30);if(active)set(result)}
 else if(mode==="jobs"){const list=await jobsBoard();if(active)setJobs(list)}
 else if(mode==="links"){const links=await mediaBoard();if(active)setMedia(links)}
 else {const s=await showcase();if(active)setStories(s)}})().catch(()=>{if(active){setLoadError(true);msg("تعذر التحميل. راجع صلاحياتك وأعد المحاولة")}});
 return ()=>{active=false}
 },[q,page,mode,refresh]);
 async function run(action:()=>Promise<unknown>){
 if(busy)return;lock(true);msg("جاري الحفظ…");
 try{await action();msg("تم الحفظ");reload(i=>i+1)}catch{msg("لم يتم الحفظ. راجع البيانات والأعداد وحدّث الصفحة لو فيه تعديل من زميل")}finally{lock(false)}
 }
 const today=formatInTimeZone(new Date(),"Africa/Cairo","yyyy-MM-dd");
 const filteredJobs=jobs?.filter(j=>j.client?.status==="confirmed"&&(!dueOnly||(j.stage!=="delivered"&&!!j.due&&j.due<=today))&&(!jobSearch.trim()||`${j.client?.customerName??""} ${j.client?.customerPhone??""} ${j.editor}`.toLowerCase().includes(jobSearch.trim().toLowerCase())));
 return <fieldset disabled={busy} dir="rtl" className="vock-tools">
 <div className="flex flex-wrap items-center gap-4"><button onClick={()=>reload(i=>i+1)}>تحديث البيانات</button><p role="status" className="text-orange-300">{message}</p></div>
 {mode==="crm"&&<>
 <form action={f=>{search(String(f.get("q")));goto(0)}}><input name="q" placeholder="الاسم أو الموبايل" maxLength={100} defaultValue={q} key={q}/><button>بحث</button><button type="button" onClick={()=>{search("");goto(0)}}>الكل</button></form>
 {!data&&!loadError&&<p role="status">جاري تحميل ملفات العملاء…</p>}
 {data&&<><h3>متابعات مستحقة</h3><div className="flex flex-wrap gap-2">{data.history.map(l=><button key={l.phone} onClick={()=>{search(l.phone);goto(0)}}>{l.phone} · {l.follow}</button>)}{!data.history.length&&"مفيش متابعات مستحقة"}</div>
 <h3>ملفات العملاء</h3>{!data.items.length&&"لا توجد نتائج"}
 <div className="va-crm-grid">{data.items.map(c=><details key={c.phone}>
 <summary><span className="va-client-title"><strong dir="auto">{c.name}</strong><small dir="ltr">{c.phone}</small></span><small className="va-muted">{c.sessions.length} جلسة مؤكدة · {c.lead?.owner||"غير مسند لموظف"}</small></summary>
 <div className="va-client-summary"><span>قيمة الحجوزات<strong>{c.total.toFixed(2)} ج.م</strong></span><span>المتبقي<strong>{c.due.toFixed(2)} ج.م</strong></span><span>الرصيد<strong>{c.hours} ساعة</strong></span></div>
 <form key={c.lead?.version??0} action={f=>run(()=>saveLead({...fields(f),phone:c.phone,version:c.lead?.version??0}))}>
 <label>المسؤول<input name="owner" defaultValue={c.lead?.owner}/></label><label>مصدر العميل<input name="source" defaultValue={c.lead?.source}/></label>
 <label>المتابعة القادمة<input type="date" name="follow" defaultValue={c.lead?.follow}/></label><label>ملاحظات<textarea name="note" defaultValue={c.lead?.note}/></label><button>حفظ الملف</button></form>
 {c.sessions.map(b=><details key={b.id}><summary>{b.date} · {b.service} · {b.job?"تعديل المونتاج":"إضافة مونتاج"}</summary><EditForm id={b.id} job={b.job} run={run} key={b.job?.version??0}/><div className="va-action-row"><a className="va-link-button" href={"/admin/whatsapp?kind=booking_reminder&id="+b.id}>تذكير مباشر</a>{b.job&&<a className="va-link-button" href={"/admin/whatsapp?kind=editing_update&id="+b.id}>تحديث مونتاج مباشر</a>}</div></details>)}</details>)}</div>
 <button disabled={!page} onClick={()=>goto(page-1)}>السابق</button> {page+1} <button disabled={!data.more} onClick={()=>goto(page+1)}>التالي</button></>}
 </>}
 {mode==="jobs"&&<><h3>متابعة التسليمات</h3><p>كل عمود يعرض مرحلة. افتح بطاقة لتعديل المونتير والموعد والمرحلة. إضافة عمل جديد من جلسة مؤكدة داخل ملف العميل.</p>
 <div className="va-action-row"><input value={jobSearch} onChange={e=>setJobSearch(e.target.value)} placeholder="اسم العميل أو المونتير" aria-label="بحث المونتاج"/><label className="va-check-line"><input type="checkbox" checked={dueOnly} onChange={e=>setDueOnly(e.target.checked)}/> المستحق والمتأخر فقط</label></div>
 <select aria-label="فلتر المونتاج" value={filter} onChange={e=>select(e.target.value)}><option value="">كل المراحل</option>{Object.entries(stages).map(([k,v])=><option key={k} value={k}>{v} · {filteredJobs?.filter(j=>j.stage===k).length??0}</option>)}</select>
 {!jobs?(loadError?null:<p role="status">جاري تحميل التسليمات…</p>):<div className="va-kanban" style={filter?{gridTemplateColumns:"minmax(205px,1fr)"}:undefined}>
 {Object.entries(stages).filter(([k])=>!filter||k===filter).map(([k,label])=>{
   const items=(filteredJobs??[]).filter(j=>j.stage===k);
   return <section className="va-kanban-column" key={k}><h4>{label}<span>{items.length}</span></h4><small className="va-muted">{items.reduce((n,j)=>n+j.reels,0)} ريلز · {items.reduce((n,j)=>n+j.episodes,0)} حلقات</small>{!items.length&&<p className="va-muted">لا توجد أعمال</p>}
   {items.map(j=><details key={j.booking}><summary><strong dir="auto">{j.client?.customerName||"عميل"}</strong><small>{j.editor}</small><span className="va-edit-meta">{j.reels} ريلز · {j.episodes} حلقات</span><small className="va-due">{j.due||"بدون تاريخ"} {j.stage!=="delivered"&&j.due&&j.due<=formatInTimeZone(new Date(),"Africa/Cairo","yyyy-MM-dd")?"· مستحق":""}</small></summary>{j.client?.status==="confirmed"?<><EditForm id={j.booking} job={j} run={run} key={j.version}/><a className="va-link-button" href={"/admin/whatsapp?kind=editing_update&id="+j.booking}>إرسال تحديث مباشر</a></>:<p>الحجز غير مؤكد</p>}</details>)}</section>
 })}</div>}</>}
 {media&&<><h3>اتصور هنا</h3><p>اختار مكان التصوير الفعلي لكل عمل عشان يظهر على صفحة السيت.</p>{media.projects.map(p=><form key={p.id} action={f=>run(()=>linkWork(p.id,String(f.get("location"))))}><strong>{p.titleAr||p.titleEn}</strong><select name="location" defaultValue={media.links.find(l=>l.project===p.id)?.location??""}><option value="">بدون ربط</option>{media.sets.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><button>حفظ الربط</button></form>)}</>}
 {stories&&<><h3>آراء العملاء والكواليس</h3><p>انشر محتوى حقيقي بعد موافقة صاحبه. شيل علامة النشر لإخفائه.</p>{[...stories,null].map(s=><form key={s?.key??"new"+refresh} action={f=>run(()=>publishStory({...fields(f),key:s?.key??crypto.randomUUID(),published:f.has("published")}))}><select name="kind" defaultValue={s?.kind}><option value="review">تقييم</option><option value="client">عميل</option><option value="bts">كواليس</option></select><input name="title" required placeholder="الاسم أو العنوان" defaultValue={s?.title}/><textarea name="body" required placeholder="التفاصيل" defaultValue={s?.body}/><label><input type="checkbox" name="published" defaultChecked={s?.published}/> نشر</label><button>{s?"تحديث":"إضافة"}</button></form>)}</>}
 </fieldset>
}
type Option={id:string;name:string};
export function QuoteBooking({id,sets,categories}:{id:string;sets:Option[];categories:Option[]}){
 const [result,set]=useState(""),[busy,lock]=useState(false);
 return <details className="vock-tools"><summary>تحويل لطلب حجز</summary><p>بنستخدم اسم العميل والسعر والعربون من العرض. الطلب مش بيقفل الميعاد قبل تأكيد الإدارة.</p>
 <form action={async f=>{lock(true);try{set(await convertQuote({...fields(f),id}))}catch{set("تعذر التحويل")}finally{lock(false)}}}>
 <input type="tel" name="phone" placeholder="الموبايل" required/><input type="date" name="date" required/><input type="time" name="start" required/>
 <label>الساعات<input type="number" name="hours" min="1" max="24" required/></label>
 <select required name="setId"><option value="">اللوكيشن</option>{sets.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
 <select required name="categoryId"><option value="">الخدمة</option>{categories.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
 <button disabled={busy}>إنشاء الطلب</button></form><p role="status">{result}</p></details>
}
