"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { saveQuotation } from "@/lib/quotation-actions";
import { calculateQuote, walletQuoteName, PACKAGE_PRESETS, type QuoteTemplate } from "@/lib/quotation-policy";

type Row={id:number;name:string;quantity:string;price:string};
const format=(n:number)=>new Intl.NumberFormat("en-EG",{style:"currency",currency:"EGP",maximumFractionDigits:2}).format(n/100);
function money(v:string){if(!/^\d+(\.\d{1,2})?$/.test(v)) return NaN;return Math.round(Number(v)*100);}
const field="w-full rounded-lg border border-neutral-600 bg-neutral-900 p-2.5 text-white";
type SavedDraft={id:string;reference:string;template:QuoteTemplate;client:string;project:string;validUntil:string;terms:string;rows:Row[];discount:string;deposit:string;wallet?:{serviceKey:"reels"|"podcast";hours:number;validityDays:number}|null};
export default function QuotationDraft({defaultDeposit,initial,reelPreset}:{defaultDeposit:number;initial?:SavedDraft;reelPreset?:{name:string;reelCount:number;sessionHours:number|null;price:number}}){
 const router=useRouter();
 const [savedId,setSavedId]=useState(initial?.id); const [share,setShare]=useState(""); const [busy,setBusy]=useState(false); const [notice,setNotice]=useState("");
 const [template,setTemplate]=useState<QuoteTemplate>(initial?.template??"customized");
 const [client,setClient]=useState(initial?.client??"");
 const [project,setProject]=useState(initial?.project??"");
 const [reference,setReference]=useState(initial?.reference??"");
 const [validUntil,setValidUntil]=useState(initial?.validUntil??"");
 const [terms,setTerms]=useState(initial?.terms??"");
 const [rows,setRows]=useState<Row[]>(initial?.rows??[{id:1,name:reelPreset?(reelPreset.name+" — "+reelPreset.reelCount+" ريلز، جلسة تصوير واحدة"+(reelPreset.sessionHours?" ("+reelPreset.sessionHours+" ساعة)":"")).slice(0,160):"",quantity:"1",price:reelPreset?String(reelPreset.price):"0"}]);
 const [nextId,setNextId]=useState((initial?.rows.length??1)+1);
 const [discount,setDiscount]=useState(initial?.discount??"0");
 const [deposit,setDeposit]=useState(initial?.deposit??String(defaultDeposit));
 const [preset,setPreset]=useState("");
 const [walletMode,setWalletMode]=useState(!!initial?.wallet),[walletService,setWalletService]=useState<"reels"|"podcast">(initial?.wallet?.serviceKey??"reels"),[walletHours,setWalletHours]=useState(String(initial?.wallet?.hours??"")),[walletDays,setWalletDays]=useState(String(initial?.wallet?.validityDays??""));
 let totals:ReturnType<typeof calculateQuote>|null=null;
 try{totals=calculateQuote(rows.map(r=>({quantity:Number(r.quantity),unitPrice:money(r.price)})),money(discount),deposit===""?NaN:Number(deposit));}catch{}
 const valid=(!walletMode||(rows.length===1&&rows[0].quantity==="1"&&Number.isInteger(+walletHours)&&+walletHours>=21&&+walletHours<=1000&&Number.isInteger(+walletDays)&&+walletDays>=1&&+walletDays<=3650))&&!!totals&&!!client.trim()&&!!project.trim()&&!!validUntil&&rows.every(r=>r.name.trim());
 const wallet=walletMode?{serviceKey:walletService,hours:+walletHours,validityDays:+walletDays}:null;
 const payload={template,client:client.trim(),project:project.trim(),validUntil,terms,lines:rows.map(r=>({name:wallet?walletQuoteName(wallet):r.name.trim(),quantity:Number(r.quantity),unitPrice:money(r.price)})),wallet,discount:money(discount),depositPercent:Number(deposit)};
 const signature=JSON.stringify(payload);
 const [persisted,setPersisted]=useState(initial?signature:"");
 const createKey=useRef<string|undefined>(undefined),saving=useRef(false);
 const canPrint=valid&&!!reference&&signature===persisted&&!busy;
 async function persist(send:boolean){
 if(!valid||saving.current||share)return;saving.current=true;setBusy(true);setNotice("");
 try{
 if(!savedId&&!createKey.current)createKey.current=crypto.randomUUID();
 const out=await saveQuotation({id:savedId,createKey:savedId?undefined:createKey.current,...payload,send});
 setSavedId(out.id);setReference(out.reference);setPersisted(signature);if(out.path)setShare((window.location.hostname==="manage.vockstudio.com"?"https://vockstudio.com":window.location.origin)+out.path);setNotice(send?"تم إصدار العرض":"تم حفظ المسودة");router.refresh();
 }catch{setNotice("تعذر حفظ العرض. راجع البيانات والعروض المحفوظة قبل إعادة المحاولة");}finally{saving.current=false;setBusy(false);}
 }
 function patch(id:number,part:Partial<Row>){setRows(old=>old.map(r=>r.id===id?{...r,...part}:r));}
 function applyPreset(i:string){
  setPreset(i); if(i==="")return;
  const p=PACKAGE_PRESETS[Number(i)]; if(!p)return;
  setRows([{id:nextId,name:p.name,quantity:"1",price:String(p.standard/100)}]);setNextId(n=>n+1);setDiscount(String((p.standard-p.offer)/100));
 }
 return <div className="va-quotation-editor text-white">
 <style>{`@media print { @page { size:A4; margin:12mm; } body { background:white!important; } body * { visibility:hidden; } #vock-quote,#vock-quote * { visibility:visible; } #vock-quote { position:absolute; inset:0; width:100%; background:white!important; color:black!important; box-shadow:none!important; border:0!important; padding:8mm!important; } #vock-quote .quote-total { background:#f5f5f5!important;color:black!important; } #vock-quote .quote-muted{color:#555!important;} #vock-quote tr{break-inside:avoid;} #vock-quote[data-print-ready="no"]{display:none!important;} }`}</style>
 <div className="mx-auto max-w-6xl">
 <p className="mb-5 text-sm text-neutral-400">أنشئ العرض واحفظه أو أصدر رابطاً خاصاً للعميل. العرض المرسل لا يتغير.</p>
 <div className="grid gap-6 lg:grid-cols-2">
 <section className="space-y-4 rounded-xl border border-neutral-800 p-4" dir="rtl"><fieldset disabled={!!share||busy} className="space-y-4">
 <label className="block">نوع العرض<select className={field} value={template} onChange={e=>setTemplate(e.target.value as QuoteTemplate)}><option value="customized">Customized Offer</option><option value="official">Official Quotation</option></select></label>
 <label className="block">اسم العميل أو الشركة<input className={field} value={client} onChange={e=>setClient(e.target.value)} maxLength={120}/></label>
 <label className="block">المشروع<input className={field} value={project} onChange={e=>setProject(e.target.value)} maxLength={120}/></label>
 <div className="grid grid-cols-2 gap-3"><label>رقم العرض<input className={field} value={reference||"تلقائي عند الحفظ"} readOnly/></label><label>صالح حتى<input type="date" className={field} value={validUntil} onChange={e=>setValidUntil(e.target.value)}/></label></div>
 <label className="flex items-center gap-2"><input type="checkbox" checked={walletMode} onChange={e=>{setWalletMode(e.target.checked);if(e.target.checked)setRows([{id:nextId,name:"Custom shooting hours package",quantity:"1",price:"0"}])}}/> باقة رصيد تصوير مخصصة (أكثر من 20 ساعة)</label>
 {walletMode&&<div className="grid gap-2 sm:grid-cols-3"><label>الخدمة<select className={field} value={walletService} onChange={e=>setWalletService(e.target.value as "reels"|"podcast")}><option value="reels">Reels</option><option value="podcast">Podcast</option></select></label><label>ساعات التصوير<input type="number" min={21} max={1000} className={field} value={walletHours} onChange={e=>setWalletHours(e.target.value)}/></label><label>صلاحية الباقة بالأيام<input type="number" min={1} max={3650} className={field} value={walletDays} onChange={e=>setWalletDays(e.target.value)}/></label></div>}
 <label className="block">اختيار باكدج (يستبدل البنود الحالية)<select className={field} disabled={walletMode} value={preset} onChange={e=>applyPreset(e.target.value)}><option value="">Custom</option>{PACKAGE_PRESETS.map((p,i)=><option key={p.name} value={i}>{p.name}</option>)}</select></label>
 {rows.map(r=><div key={r.id} className="space-y-2 rounded-lg border border-neutral-700 p-2"><label className="block">الخدمة<input className={field} readOnly={walletMode} value={walletMode?(walletService+" – "+walletHours+" shooting hours · "+walletDays+" days"):r.name} onChange={e=>patch(r.id,{name:e.target.value})} maxLength={160}/></label><div className="grid grid-cols-2 gap-2"><label>العدد<input type="number" min="1" max="1000" step="1" className={field} readOnly={walletMode} value={r.quantity} onChange={e=>patch(r.id,{quantity:e.target.value})}/></label><label>سعر الوحدة EGP<input type="number" min="0" step=".01" className={field} value={r.price} onChange={e=>patch(r.id,{price:e.target.value})}/></label></div><button type="button" disabled={rows.length===1} className="text-sm text-red-400 disabled:opacity-30" onClick={()=>setRows(old=>old.filter(x=>x.id!==r.id))}>حذف البند</button></div>)}
 <button type="button" disabled={walletMode||rows.length>=100} className="text-orange-400" onClick={()=>{setRows(old=>[...old,{id:nextId,name:"",quantity:"1",price:"0"}]);setNextId(n=>n+1);}}>+ إضافة خدمة</button>
 <div className="grid grid-cols-2 gap-2"><label>الخصم بالجنيه<input type="number" min="0" step=".01" className={field} value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>العربون %<input type="number" min="0" max="100" step="1" className={field} value={deposit} onChange={e=>setDeposit(e.target.value)}/></label></div>
 <label className="block">الشروط والتسليم<textarea className={field} rows={4} value={terms} onChange={e=>setTerms(e.target.value)} maxLength={2000}/></label>
 </fieldset>
 {!valid&&<p className="text-sm text-orange-300">أكمل بيانات العميل والعرض والبنود وتأكد من صحة الحسابات.</p>}
 {!canPrint&&reference&&<p className="text-sm text-orange-300">احفظ التعديلات قبل طباعة العرض.</p>}<button disabled={!canPrint} onClick={()=>{if(canPrint)window.print()}} className="w-full rounded-lg bg-orange-500 p-3 font-bold text-black disabled:opacity-40">طباعة / حفظ PDF</button>
 <div className="flex gap-2"><button disabled={!valid||busy||!!share} onClick={()=>persist(false)} className="btn-secondary disabled:opacity-40">حفظ مسودة</button><button disabled={!valid||busy||!!share} onClick={()=>persist(true)} className="rounded bg-orange-600 p-2 disabled:opacity-40">إصدار رابط العميل</button></div>
 {notice&&<p role="status">{notice}</p>}
 {share&&<div className="space-y-2"><input readOnly value={share} className={field} dir="ltr"/><button onClick={()=>navigator.clipboard.writeText(share).then(()=>setNotice("تم نسخ الرابط")).catch(()=>setNotice("انسخ الرابط يدوياً"))}>نسخ الرابط</button></div>}
 </section>
 <article id="vock-quote" data-print-ready={canPrint?"yes":"no"} className="self-start rounded-xl border border-orange-500/50 bg-neutral-900 p-6 text-white shadow-xl" dir="ltr">
 <header className="border-b border-orange-500 pb-5"><div className="flex items-center justify-between gap-4"><strong className="text-4xl font-black tracking-tighter">VOCK</strong><span className="text-xs font-bold uppercase tracking-widest text-orange-500">{template==="customized"?"Exclusive offer":"Official quotation"}</span></div><p className="quote-muted mt-1 text-xs tracking-wide text-neutral-400">Visual Output Creators Kingdom</p></header>
 <h2 className="mt-6 text-2xl font-black">{template==="customized"?"YOUR CUSTOMIZED PACKAGE":"PRODUCTION QUOTATION"}</h2>
 <div className="my-5 grid grid-cols-2 gap-4 text-sm">
 {[[ "Prepared for",client],["Quotation no.",reference],["Project",project.trim()],["Valid until",validUntil]].map(([k,v])=><div key={k}><div className="quote-muted text-xs uppercase text-neutral-400">{k}</div><div dir="auto" className="font-medium break-words">{v||"—"}</div></div>)}
 </div>
 <table className="w-full table-fixed border-collapse text-sm"><thead className="border-b border-orange-500 text-orange-500"><tr><th className="w-1/2 py-2 text-left">Service</th><th className="w-1/6 text-right">Qty</th><th className="text-right">Amount</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-b border-neutral-500/30"><td dir="auto" className="break-words py-3">{wallet?walletQuoteName(wallet):r.name.trim()||"—"}</td><td className="text-right">{r.quantity}</td><td className="text-right">{Number.isFinite(money(r.price)*Number(r.quantity))?format(money(r.price)*Number(r.quantity)):"—"}</td></tr>)}</tbody></table>
 {totals&&<div className="mt-5 space-y-2 text-sm"><div className="flex justify-between"><span>Standard price</span><span>{format(totals.subtotal)}</span></div><div className="flex justify-between"><span>Discount</span><span>{format(totals.discount)}</span></div><div className="quote-total rounded-lg border border-orange-500 p-4"><p className="text-xs uppercase tracking-widest text-orange-500">Your total</p><p className="text-3xl font-black">{format(totals.total)}</p></div><div className="flex justify-between"><span>Booking deposit</span><span>{format(totals.deposit)}</span></div><div className="flex justify-between"><span>Remaining balance</span><span>{format(totals.balance)}</span></div></div>}
 {terms&&<div className="mt-6 border-t border-neutral-500 pt-3"><h3 className="text-xs font-bold uppercase text-orange-500">Terms</h3><p dir="auto" className="whitespace-pre-wrap break-words text-sm">{terms}</p></div>}
 <footer className="quote-muted mt-8 border-t border-orange-500 pt-4 text-center text-xs tracking-wide text-neutral-400">VOCK STUDIO · MORE THAN A STUDIO<br/>vockstudio.com</footer>
 </article>
 </div>
 </div>
 </div>;
}


