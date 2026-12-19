"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import dynamic from "next/dynamic";
import type {Locale} from "@/lib/i18n";
import {t} from "@/lib/i18n";
import {loadHeroControl,saveHeroControl,saveHeroPhotoOrder,uploadHeroPhoto} from "@/lib/hero-motion-actions";
import {updateHeroVideo} from "@/lib/admin-actions";
import {DEFAULT_HERO_MOTION,selectHeroMedia,type HeroMotionSettings} from "@/lib/hero-motion-settings";
import {HERO_LAB_MODES} from "@/lib/hero-lab";
import {publicCatalogUrl} from "@/lib/catalog-blob-policy";
const HeroPreview=dynamic(()=>import("./HeroMotionLab"),{ssr:false});
const names={depth:["معرض المنظور","Depth gallery"],cinematic:["انتقال سينمائي","Cinematic reveal"],layers:["كولاج متحرك","Living collage"],editorial:["عرض تحريري","Editorial studio"]};
const input="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100";
const button="min-h-11 rounded-md border border-neutral-700 px-3 py-2 text-sm hover:border-orange-500 disabled:opacity-40";
async function photoData(file:File){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)throw Error("image");
 const bitmap=await createImageBitmap(file);
 try{const canvas=document.createElement("canvas"),scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");if(!ctx)throw Error("canvas");ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);for(const quality of [.8,.65,.5,.35]){const v=canvas.toDataURL("image/jpeg",quality);if(v.length<690000)return v;}throw Error("size");}finally{bitmap.close();}
}
export default function HeroControlPanel({locale}:{locale:Locale}){
 const ar=locale==="ar",tr=(a:string,b:string)=>ar?a:b,strings=t(locale),router=useRouter();
 const [draft,setDraft]=useState<HeroMotionSettings>(DEFAULT_HERO_MOTION);
 const [images,setImages]=useState<string[]>([]),[catalog,setCatalog]=useState<string[]>([]),[video,setVideo]=useState("");
 const [order,setOrder]=useState<number[]>([]),[photoRevision,setPhotoRevision]=useState(""),[homepage,setHomepage]=useState("/");
 const orderedImages=order.map(i=>images[i]);
 const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [revision,setRevision]=useState(0),[preview,setPreview]=useState<{config:HeroMotionSettings;frames:string[];revision:number}|null>(null);
 async function reload(){const r=await loadHeroControl();setDraft(r.config);setImages(r.images);setOrder(r.images.map((_,i)=>i));setPhotoRevision(r.photoRevision);setHomepage(r.homepage);setCatalog(r.catalog);setVideo(r.video??"");setLoaded(true);}
 useEffect(()=>{let active=true;loadHeroControl().then(r=>{if(active){setDraft(r.config);setImages(r.images);setOrder(r.images.map((_,i)=>i));setPhotoRevision(r.photoRevision);setHomepage(r.homepage);setCatalog(r.catalog);setVideo(r.video??"");setLoaded(true)}}).catch(()=>{if(active)setError(tr("تعذر تحميل إعدادات الهيرو","Could not load hero settings"))});return()=>{active=false}},[locale]);
 const change=<K extends keyof HeroMotionSettings>(key:K,value:HeroMotionSettings[K])=>{setDraft(p=>({...p,[key]:value}));setNotice("");};
 async function run(action:()=>Promise<void>,message:string){setBusy(true);setError("");setNotice("");try{await action();setNotice(message);router.refresh()}catch{setError(tr("تعذر إتمام الحفظ. راجع البيانات وحاول مرة أخرى.","Could not save. Check your entries and retry."))}finally{setBusy(false)}}
 function move(i:number,delta:number){setOrder(old=>{const j=i+delta;if(j<0||j>=old.length)return old;const next=[...old];[next[i],next[j]]=[next[j],next[i]];return next});}
 function showPreview(){setRevision(r=>r+1);setPreview({config:{...draft},frames:selectHeroMedia(draft,catalog,orderedImages),revision:revision+1});}
 if(!loaded)return <div className="space-y-3"><p role="status">{error||tr("جاري تحميل إعدادات الهيرو…","Loading hero settings…")}</p>{error&&<button className={button} onClick={()=>void run(reload,tr("تم التحميل","Loaded"))}>{tr("إعادة المحاولة","Retry")}</button>}</div>;
 return <section className="space-y-5 text-neutral-100">
 <header><h2 className="text-xl font-bold">{tr("التحكم في الهيرو","Hero control")}</h2><p className="mt-2 text-sm text-neutral-400">{tr("اختر التصميم واضبط الحركة والصور، ثم عاين قبل الحفظ. إعدادات النسخة التجريبية منفصلة عن الموقع الأساسي.","Choose the design and tune motion and photos. Preview before saving. Staging settings are isolated from production.")}</p></header>
 <div className="grid gap-4 rounded-lg border border-neutral-800 p-4 sm:grid-cols-2">
 <label className="space-y-2 text-sm">{tr("التصميم","Design")}<select className={input} value={draft.mode} onChange={e=>change("mode",e.target.value as HeroMotionSettings["mode"])}>{HERO_LAB_MODES.map(m=><option key={m} value={m}>{names[m][ar?0:1]}</option>)}</select></label>
 <label className="space-y-2 text-sm">{tr("مصدر الصور","Photo source")}<select className={input} value={draft.source} onChange={e=>change("source",e.target.value as HeroMotionSettings["source"])}><option value="catalog">{tr("صور السيتات تلقائيًا","Automatic studio sets")}</option><option value="custom">{tr("صور مخصصة أولًا","Custom images first")}</option></select></label>
 <label className="space-y-2 text-sm">{tr("سرعة الحركة","Motion speed")} · {draft.speed.toFixed(2)}×<input className="block w-full accent-orange-500" type="range" min=".5" max="1.5" step=".05" value={draft.speed} onChange={e=>change("speed",Number(e.target.value))}/></label>
 <label className="space-y-2 text-sm">{tr("عمق المنظور (معرض المنظور فقط)","Perspective (depth gallery only)")} · {draft.depth.toFixed(2)}×<input className="block w-full accent-orange-500 disabled:opacity-40" type="range" disabled={draft.mode!=="depth"} min=".75" max="1.25" step=".05" value={draft.depth} onChange={e=>change("depth",Number(e.target.value))}/></label>
 {([["autoplay","تشغيل تلقائي","Autoplay"],["lighting","إضاءة سينمائية (المنظور)","Cinematic lighting (depth)"],["interactive","السحب بالماوس واللمس (المنظور)","Mouse and touch drag (depth)"],["intro","ظهور العنوان تدريجيًا","Title entrance"]] as const).map(([key,a,b])=><label key={key} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={draft[key]} onChange={e=>change(key,e.target.checked)} className="h-4 w-4 accent-orange-500"/>{tr(a,b)}</label>)}
 <div className="flex flex-wrap gap-2 sm:col-span-2"><button className={button} onClick={showPreview}>{tr("معاينة الإعدادات","Preview settings")}</button><button className={button} disabled={busy} onClick={()=>{setDraft({...DEFAULT_HERO_MOTION});setNotice("")}}>{tr("استعادة الافتراضي","Reset draft")}</button><button className="btn-primary" disabled={busy} onClick={()=>void run(async()=>{setDraft(await saveHeroControl(draft))},tr("تم حفظ إعدادات الحركة","Motion settings saved"))}>{tr("حفظ إعدادات الحركة","Save motion settings")}</button></div>
 </div>
 {preview&&preview.frames.length>=2&&<div className="vock-hero-admin-preview"><HeroPreview key={preview.revision} config={preview.config} frames={preview.frames.map(src=>({src,unoptimized:publicCatalogUrl(src)||src.startsWith("data:")}))} ar={ar} title1={strings.hero_title_1} title2={strings.hero_title_2} eyebrow={strings.hero_eyebrow} description={strings.hero_sub} cta={strings.hero_cta} adminPreview/></div>}
 <div className="rounded-lg border border-neutral-800 p-4 space-y-3"><h3 className="font-semibold">{tr("الصور المخصصة","Custom hero photos")}</h3><p className="text-xs text-neutral-400">{tr("أول 7 صور تظهر في معرض المنظور. الرفع يحفظ الصورة فورًا؛ احفظ الترتيب والحذف بعد التعديل، واختر الصور المخصصة من مصدر الصور.","The first seven images appear in depth gallery. Uploads save immediately; save order/removals after editing, then choose custom images.")}</p>
 <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">{orderedImages.map((img,i)=><div key={i} className="min-w-0 space-y-2"><img src={img} alt={tr("صورة "+(i+1),"Photo "+(i+1))} className="aspect-[4/3] w-full rounded object-cover"/><div className="flex flex-wrap gap-1"><button className={button} disabled={busy||i===0} onClick={()=>move(i,-1)}>{tr("قبل","Earlier")}</button><button className={button} disabled={busy||i===order.length-1} onClick={()=>move(i,1)}>{tr("بعد","Later")}</button><button className={button} disabled={busy} onClick={()=>setOrder(old=>old.filter((_,j)=>j!==i))}>{tr("حذف","Remove")}</button></div></div>)}</div>
 <label className="block text-sm">{tr("إضافة صورة","Add photo")}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy||images.length>=20} className="mt-2 block max-w-full text-xs" onChange={e=>{const f=e.target.files?.[0];e.target.value="";if(f){setBusy(true);setError("");photoData(f).then(v=>uploadHeroPhoto(v,photoRevision)).then(r=>{setImages(r.images);setPhotoRevision(r.photoRevision);setOrder(old=>[...old,r.images.length-1]);setNotice(tr("تم رفع الصورة؛ احفظ الترتيب بعد التعديل","Photo uploaded; save the order after editing"))}).catch(()=>setError(tr("تعذر رفع الصورة. راجع الحجم أو أعد تحميل الإعدادات","Upload failed. Check size or reload settings"))).finally(()=>setBusy(false))}}}/></label>
 <button className="btn-primary" disabled={busy} onClick={()=>void run(async()=>{const latest=await saveHeroPhotoOrder(order,photoRevision);setImages(latest.images);setPhotoRevision(latest.photoRevision);setOrder(latest.images.map((_,i)=>i))},tr("تم حفظ الصور وترتيبها","Photos and order saved"))}>{tr("حفظ الصور","Save photos")}</button>
 </div>
 <div className="rounded-lg border border-neutral-800 p-4 space-y-3"><h3 className="font-semibold">{tr("فيديو العرض الحالي","Existing showreel video")}</h3><p className="text-xs text-neutral-400">{tr("الفيديو يظهر في زر شاهد الفيديو؛ تصاميم الحركة الجديدة تستخدم الصور.","The video remains available through Watch film; the new motion designs use photos.")}</p><input type="url" dir="ltr" className={input} value={video} placeholder="https://…/studio.mp4" onChange={e=>setVideo(e.target.value)}/><button className={button} disabled={busy} onClick={()=>void run(async()=>{await updateHeroVideo(video.trim()||null)},tr("تم حفظ الفيديو","Video saved"))}>{tr("حفظ الفيديو","Save video")}</button></div>
 {error&&<p role="alert" className="text-red-400">{error}</p>}{notice&&<p role="status" className="text-green-400">{notice}</p>}
 <a className="vock-inline-link" href={homepage} target="_blank" rel="noopener noreferrer">{tr("فتح واجهة الموقع في تبويب جديد","Open homepage in new tab")}</a>
 </section>;
}
