import {prisma} from "@/lib/prisma";
import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import BulbulOperationsPanel from "@/components/BulbulOperationsPanel";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {workModules} from "@/lib/bulbul-operations-policy";
export const dynamic="force-dynamic";
export const metadata={title:"Bulbul Operations",robots:{index:false,follow:false}};
export default async function BulbulWorkPage(){
 const session=await getAccountSession();
 if(!session)return redirect("/admin/login");
 if(session.mustChangePassword)return redirect("/admin/account");
 if(!workModules(session).length)return redirect("/admin");
 const {sessionVersion,mustChangePassword,...user}=session;
 const locale=await getLocale();
 return <AdminShell user={user} locale={locale} active="bulbul">{user.isOwner&&<Quality ar={locale==="ar"}/>}<BulbulOperationsPanel locale={locale} owner={user.isOwner}/></AdminShell>;
}

async function Quality({ar}:{ar:boolean}){
 const t=(a:string,b:string)=>ar?a:b;
 const data=await prisma.aiUsageHour.groupBy({by:["audience","topic","outcome"],where:{hour:{gte:new Date(Date.now()-30*86400000)},outcome:{startsWith:"quality_"}},_sum:{hits:true}}).catch(()=>null);
 const reasons:Record<string,string>={misread:t("فهم غلط","Misunderstood"),incorrect:t("معلومة غلط","Incorrect"),repeated:t("تكرار","Repeated"),verbose:t("إطالة","Too long"),other:t("أخرى","Other")};
 const flags:Record<string,string>={repair:t("تصحيح من المستخدم","User corrections"),duplicate:t("تكرار","Duplicate"),unverified_action:t("تنفيذ غير موثّق","Unverified action"),generic_clarification:t("توضيح عام","Generic clarification"),grounding_or_length:t("أرقام أو طول الرد","Numbers or length"),completion_limit:t("رد غير مكتمل","Incomplete"),gateway:t("تعذر استخدام النموذج","Model unavailable"),limited:t("حد الاستخدام","Usage limit")};
 const names:Record<string,string>={catalog:"عام",overview:"ملخص",finance:"تحصيل",marketing:"تسويق",bookings:"حجوزات",booking:"حجز",health:"النظام",quotations:"عروض سعر",editing:"مونتاج",location:"لوكيشن",reels:"ريلز",photography:"فوتوغرافي",podcast:"بودكاست",policy:"الشروط",contact:"تواصل"};
 return <details dir={ar?"rtl":"ltr"} style={{border:"1px solid #ad805e77",borderRadius:16,padding:16,marginBlock:14}}>
 <summary style={{cursor:"pointer",fontWeight:700}}>{t("جودة ردود بلبل · آخر ٣٠ يوم","Bulbul response quality · Last 30 days")}</summary>
 {!data?t("تعذر تحميل المؤشرات","Metrics unavailable"):<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,270px),1fr))",gap:16}}>
 {["customer","owner"].map(a=>{
 const rows=data.filter(r=>r.audience===a);
 const count=(k:string)=>rows.filter(r=>r.outcome==="quality_"+k).reduce((v,r)=>v+(r._sum.hits??0),0);
 const positive=count("helpful"),total=positive+Object.keys(reasons).reduce((v,k)=>v+count(k),0);
 const items=(labels:Record<string,string>)=>rows.filter(r=>labels[r.outcome.slice(8)]).sort((a,b)=>(b._sum.hits??0)-(a._sum.hits??0)).map(r=><li key={r.topic+r.outcome}>{labels[r.outcome.slice(8)]} · {ar?names[r.topic]??r.topic:r.topic} ({r._sum.hits})</li>);
 return <section key={a}><h3>{a==="owner"?t("الإدارة","Management"):t("السيلز","Sales")}</h3>
 <p>{count("reply")} {t("رد","replies")} · {total} {t("تقييم","ratings")}</p>
 <strong>{total?t("مفيد من التقييمات","Rated helpful")+" "+Math.round(100*positive/total)+"%":t("لسه مفيش تقييمات","No ratings yet")}</strong>
 <ul>{items(reasons)}</ul>
 <b>{t("إشارات آلية تحتاج مراجعة","Automatic review signals")}</b><ul>{items(flags)}</ul>
 </section>})}</div>}
 <small>{t("من بداية تفعيل القياس. الإشارات مش أخطاء مؤكدة. مفيش نصوص محادثات محفوظة في التقييم.","Since tracking started. Signals require review. No chat text is stored in ratings.")}</small>
 </details>
}
