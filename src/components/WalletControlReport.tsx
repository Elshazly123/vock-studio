"use client";
import {useEffect,useState} from "react";
import {loadWalletControlReport} from "@/lib/wallet-report-actions";
import {walletAuditLabels} from "@/lib/wallet-audit-labels";
import {walletServiceLabel} from "@/lib/wallet-display";
import {formatEGP} from "@/lib/types";
type Report=Awaited<ReturnType<typeof loadWalletControlReport>>;
const services=["location","reels","podcast"];
const methods:Record<string,string>={cash:"نقدي",instapay:"InstaPay",bank_transfer:"تحويل بنكي",card:"بطاقة",wallet:"محفظة إلكترونية",other:"أخرى",legacy:"سجل قديم"};
const money=(n:number)=>formatEGP(n/100);
const totals=(rows:{sales:number;payments:number;refunds:number}[])=>rows.reduce((a,r)=>({sales:a.sales+r.sales,payments:a.payments+r.payments,refunds:a.refunds+r.refunds}),{sales:0,payments:0,refunds:0});
const tableClass="w-full text-sm text-right whitespace-nowrap [&_th]:p-2 [&_td]:p-2 [&_th]:text-neutral-400 [&_tr]:border-b [&_tr]:border-neutral-800";
export default function WalletControlReport({onWallet}:{onWallet:(id:string)=>void}){
 const [period,setPeriod]=useState<7|30|90>(30),[report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{let live=true;setLoading(true);setError(false);setReport(null);loadWalletControlReport(period).then(r=>{if(live)setReport(r)}).catch(()=>{if(live)setError(true)}).finally(()=>{if(live)setLoading(false)});return()=>{live=false}},[period,revision]);
 const cash=totals(report?.cash??[]),issues=report?.audit.reduce((n,r)=>n+r.count,0)??0;
 return <article className="va-panel space-y-5" aria-busy={loading}>
 <div className="flex flex-wrap justify-between gap-3 items-center"><div><h2 className="text-lg font-bold">رقابة وأداء الباقات</h2><p className="va-muted">خاص بصاحب الحساب · التحصيل الفعلي ومطابقة الساعات</p></div><div className="flex flex-wrap gap-2">{([7,30,90] as const).map(d=><button key={d} type="button" className={period===d?"va-primary":"va-link-button"} aria-pressed={period===d} onClick={()=>setPeriod(d)}>{d} يوم</button>)}<button type="button" className="va-link-button" onClick={()=>setRevision(v=>v+1)}>تحديث</button></div></div>
 {loading&&<p role="status" className="va-muted">جاري مطابقة الحسابات والحجوزات...</p>}{error&&<p role="alert" className="text-red-300">تعذر تحميل التقرير. لم يتم اعتماد نتيجة الفحص؛ حاول مرة أخرى.</p>}
 {report&&<>
 <p className="text-xs text-neutral-400">حركات من {report.window.start} إلى ما قبل {report.window.end} (أيام مكتملة بتوقيت القاهرة). الأرصدة الحالية لحظة الفحص.</p>
 <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[["باقات مباعة",cash.sales],["تحصيل الباقات",money(cash.payments)],["استرداد الباقات",money(cash.refunds)],["صافي التحصيل",money(cash.payments-cash.refunds)]].map(([label,value])=><div key={label} className="va-metric"><p>{label}</p><strong>{value}</strong></div>)}</div>
 <div className={"rounded-lg border p-4 space-y-3 "+(issues?"border-amber-800 bg-amber-950/20":"border-green-900 bg-green-950/10")}><h3 className="font-bold">{issues?"توجد "+issues+" حالة عدم تطابق تحتاج مراجعة":"لم يُرصد عدم تطابق في الفحوص المحددة"}</h3><p className="va-muted">الفحص للبيانات الحالية وليس للفترة المختارة. النتيجة لا تعدل البيانات تلقائيًا.</p>
 {report.audit.map(r=><details key={r.issue} className="border-t border-neutral-800 pt-2"><summary className="cursor-pointer font-semibold">{walletAuditLabels[r.issue]?.title??r.issue} · {r.count}</summary><p className="va-muted mt-2">{walletAuditLabels[r.issue]?.action}</p><div className="flex flex-wrap gap-2 mt-2">{r.ids.map((id,i)=><button type="button" key={id} className="va-link-button" title={id} onClick={()=>onWallet(id)}>فتح الباقة {i+1}</button>)}</div>{r.count>r.ids.length&&<p className="va-muted">معروض أول {r.ids.length} باقة من هذا النوع.</p>}</details>)}
 </div>
 <h3 className="font-bold">التحصيل وحركة الساعات حسب الخدمة</h3>
 <div className="overflow-x-auto"><table className={tableClass}><thead><tr>{["الخدمة","مبيعات","تحصيل","استرداد","الصافي","ساعات مباعة","صافي ساعات مخصومة"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{services.map(s=>{const f=totals(report.cash.filter(r=>r.service===s)),m=report.movements.find(r=>r.service===s);return <tr key={s}><td>{walletServiceLabel(s)}</td><td>{f.sales}</td><td>{money(f.payments)}</td><td>{money(f.refunds)}</td><td>{money(f.payments-f.refunds)}</td><td>{m?.purchased??0}</td><td>{(m?.debited??0)-(m?.restored??0)}</td></tr>})}</tbody></table></div>
 <p className="va-muted">الساعات المخصومة تشمل الحجوزات المؤكدة، حتى لو لسه موعد التصوير مجاش. إلغاءات الاسترداد والتعديلات محسوبة من سجل الحركة.</p>
 <h3 className="font-bold">الأرصدة الحالية حسب الحالة</h3>
 <div className="overflow-x-auto"><table className={tableClass}><thead><tr>{["الخدمة","متاحة للحجز","مجمدة","منتهية","مغلقة (غير متاحة)","قيمة المتاح والمجمد تقديريًا"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{services.map(s=>{const r=report.stock.find(r=>r.service===s);return <tr key={s}><td>{walletServiceLabel(s)}</td><td>{r?.activeHours??0} س</td><td>{r?.frozenHours??0} س</td><td>{r?.expiredHours??0} س</td><td>{r?.closedHours??0} س</td><td>{money(r?.estimatedCents??0)}</td></tr>})}</tbody></table></div>
 <p className="va-muted">قيمة الرصيد تقديرية بناءً على سعر الشراء؛ لا تعتبر مبلغًا واجب الاسترداد. المنتهية والمغلقة غير قابلة للحجز.</p>
 <div className="grid lg:grid-cols-2 gap-4"><section className="space-y-2"><h3 className="font-bold">طرق التحصيل</h3><div className="overflow-x-auto"><table className={tableClass}><thead><tr><th>الطريقة</th><th>تحصيل</th><th>استرداد</th><th>صافي</th></tr></thead><tbody>{[...new Set(report.cash.map(r=>r.method))].map(m=>{const f=totals(report.cash.filter(r=>r.method===m));return <tr key={m}><td>{methods[m]??"غير مصنفة"}</td><td>{money(f.payments)}</td><td>{money(f.refunds)}</td><td>{money(f.payments-f.refunds)}</td></tr>})}</tbody></table></div>{!report.cash.length&&<p className="va-muted">لا توجد حركات في الفترة.</p>}</section><section className="space-y-2"><h3 className="font-bold">التحصيل المسجل بواسطة الفريق</h3><div className="overflow-x-auto"><table className={tableClass}><thead><tr><th>الموظف</th><th>مبيعات</th><th>تحصيل</th><th>استرداد</th></tr></thead><tbody>{report.staff.map(r=><tr key={r.actor}><td>{r.name}</td><td>{r.sales}</td><td>{money(r.payments)}</td><td>{money(r.refunds)}</td></tr>)}</tbody></table></div>{!report.staff.length&&<p className="va-muted">لا توجد حركات في الفترة.</p>}{report.staff.length===100&&<p className="va-muted">معروض أول 100 موظف حسب التحصيل.</p>}</section></div>
 </>}
 </article>;
}
