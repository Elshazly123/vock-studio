"use client";
import {useEffect,useRef,useState} from "react";
import type {Locale} from "@/lib/i18n";
import {savePortfolioProject,publishPortfolioProject} from "@/lib/portfolio-actions";
import {preparePortfolioUpload,finishPortfolioUpload,portfolioStorageStatus} from "@/lib/portfolio-asset-actions";
import {uploadInput} from "@/lib/portfolio-upload-rules";
import {putFile} from "./PortfolioUploadPanel";
type Category={id:string;nameAr:string;nameEn:string;slug:string};
const field="w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100";
function thumb(source:CanvasImageSource,w:number,h:number):Promise<Blob>{
 return new Promise((resolve,reject)=>{
  const c=document.createElement("canvas"),scale=Math.min(1,960/Math.max(w,h));c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  const ctx=c.getContext("2d");if(!ctx){reject(Error("Canvas unavailable"));return;}
  ctx.drawImage(source,0,0,c.width,c.height);c.toBlob(b=>b&&b.size<=650*1024?resolve(b):reject(Error("Cover too large")),"image/jpeg",0.72);
 });
}
async function mediaCover(file:File):Promise<{blob:Blob;portrait:boolean}>{
 const url=URL.createObjectURL(file);
 try{
  if(file.type.startsWith("image/")){
   const img=new Image();img.src=url;await img.decode();
   return {blob:await thumb(img,img.naturalWidth,img.naturalHeight),portrait:img.naturalHeight>img.naturalWidth};
  }
  const v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";
  try{
   await new Promise<void>((resolve,reject)=>{
    const timer=window.setTimeout(()=>{cleanup();reject(Error("Video preview timeout"))},10000);
    function cleanup(){clearTimeout(timer);v.onloadeddata=null;v.onerror=null;}
    v.onloadeddata=()=>{cleanup();resolve();};v.onerror=()=>{cleanup();reject(Error("Video decode failed"));};v.src=url;v.load();
   });
   if(!v.videoWidth||!v.videoHeight)throw Error("Video dimensions unavailable");
   return {blob:await thumb(v,v.videoWidth,v.videoHeight),portrait:v.videoHeight>v.videoWidth};
  }finally{v.removeAttribute("src");v.load();}
 }finally{URL.revokeObjectURL(url);}
}
export default function QuickPortfolioUpload({categories,locale,onCancel,onBusy,onDone}:{categories:Category[];locale:Locale;onCancel:()=>void;onBusy:(busy:boolean)=>void;onDone:(id?:string,published?:boolean)=>Promise<void>}){
 const ar=locale==="ar", [title,setTitle]=useState(""),[categoryId,setCategoryId]=useState(""),[description,setDescription]=useState(""),[files,setFiles]=useState<File[]>([]),[cover,setCover]=useState<File|null>(null),[busy,setBusy]=useState(false),[ready,setReady]=useState<boolean|null>(null),[message,setMessage]=useState(""),[progress,setProgress]=useState(0),[status,setStatus]=useState(""),[featured,setFeatured]=useState(false);
 const lock=useRef(false),picker=useRef<HTMLInputElement>(null),slug=useRef("");
 useEffect(()=>{let live=true;portfolioStorageStatus().then(r=>{if(live)setReady(r)}).catch(()=>{if(live)setReady(false)});return()=>{live=false};},[]);
 function select(next:File[]){
  if(busy)return;
  if(next.length>12||next.filter(f=>f.type.startsWith("video/")).length>1||next.some(f=>!uploadInput.safeParse({projectId:"draft",mime:f.type,bytes:f.size}).success)){setMessage(ar?"اختار فيديو واحد حتى 100 MB أو صور حتى 10 MB للصورة، بحد أقصى 12 ملف.":"Choose one video up to 100 MB and images up to 10 MB each, max 12 files.");return;}
  setFiles(next);setMessage("");if(next[0]&&!title.trim())setTitle(next[0].name.replace(/\.[^.]+$/,"").replace(/[_-]+/g," ").slice(0,120));
 }
 async function submit(publish:boolean){
  if(lock.current||ready!==true||!title.trim()||!categoryId||!files.length)return;
  if(publish&&!window.confirm(ar?"تأكيد نشر هذا العمل وإتاحة ملفاته لزوار الموقع؟":"Publish this work and make its media available to site visitors?"))return;
  lock.current=true;setBusy(true);onBusy(true);setProgress(0);setMessage("");let id:string|undefined;let published=false;
  try{
   setStatus(ar?"تجهيز الغلاف…":"Preparing cover…");
   const video=files.find(f=>f.type.startsWith("video/"));
   let generated:{blob:Blob;portrait:boolean}|null=null;
   try{generated=await mediaCover(video??files[0]);}catch{}
   const finalCover=cover?await mediaCover(cover):generated;
   if(!finalCover){setMessage(ar?"تعذر استخراج الغلاف تلقائيًا. اختار صورة غلاف من الإعدادات الإضافية.":"Couldn't generate a cover. Choose a cover image in optional settings.");return;}
   if(!slug.current)slug.current="work-"+crypto.randomUUID();
   const f=new FormData();for(const [k,v] of Object.entries({titleAr:title.trim(),titleEn:title.trim(),slug:slug.current,categoryId,orientation:(generated??finalCover).portrait?"portrait":"landscape",client:"",descriptionAr:description,descriptionEn:description,serviceAr:"",serviceEn:"",videoUrl:""}))f.set(k,v);
   if(featured)f.set("featured","on");f.set("cover",finalCover.blob,"cover.jpg");
   setStatus(ar?"حفظ المشروع…":"Saving project…");
   const project=await savePortfolioProject(f);if("error" in project||!project.projectId)throw Error("Unable to save project");
   id=project.projectId;
   for(let i=0;i<files.length;i++){
    const file=files[i];setStatus((ar?"رفع ":"Uploading ")+(i+1)+"/"+files.length+" · "+file.name);
    const upload=await preparePortfolioUpload({projectId:id,mime:file.type,bytes:file.size});
    if(!("url" in upload)||!upload.url||!upload.id)throw Error("Unable to prepare upload");
    await putFile(upload.url,file,p=>setProgress(Math.round((i+p/100)/files.length*100)));
    const finish=await finishPortfolioUpload(upload.id);if("error" in finish)throw Error("Unable to verify upload");
   }
   if(publish){const r=await publishPortfolioProject(id,true);if("error" in r)throw Error("Unable to publish");published=true;}
   await onDone(undefined,published);
  }catch{
   if(id){await onDone(id,false);}else{setMessage(ar?"تعذر حفظ العمل. راجع البيانات واتصال التخزين.":"Unable to save. Check the details and storage connection.");}
  }finally{setBusy(false);lock.current=false;onBusy(false);}
 }
 return <section className="card-frame mx-auto max-w-2xl space-y-5 p-5 sm:p-7" dir={ar?"rtl":"ltr"}>
 <header><h3 className="text-xl font-bold">{ar?"إضافة عمل جديد":"Add new work"}</h3><p className="mt-1 text-sm text-neutral-400">{ar?"اختار الملفات واكتب الاسم وانشر. الأعمال المنشورة مؤهلة للظهور تلقائيًا في الرئيسية حسب التثبيت وتاريخ النشر.":"Choose files, give your work a name, and publish. Published works are eligible for the homepage based on pin priority and publication date."}</p></header>
 <button type="button" disabled={busy} onClick={()=>picker.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();select(Array.from(e.dataTransfer.files))}} className="flex min-h-36 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-orange-500/60 bg-neutral-950 p-5 text-center hover:bg-neutral-900 disabled:opacity-50">
 <span aria-hidden="true" className="text-3xl text-orange-400">↑</span><strong>{ar?"اختار فيديو أو صور":"Choose video or photos"}</strong><span className="text-xs text-neutral-400">{ar?"اضغط هنا أو اسحب الملفات · MP4 / WebM / JPG / PNG / WebP":"Click or drop files · MP4 / WebM / JPG / PNG / WebP"}</span></button>
 <input ref={picker} type="file" multiple accept="video/mp4,video/webm,image/jpeg,image/png,image/webp" className="hidden" onChange={e=>{select(Array.from(e.target.files??[]));e.target.value="";}}/>
 {!!files.length&&<ul className="space-y-2">{files.map((f,i)=><li key={i} className="flex items-center gap-2 rounded-md bg-neutral-950 p-3 text-sm"><span className="min-w-0 flex-1 break-all">{f.name} <span className="text-xs text-neutral-500">({(f.size/1048576).toFixed(1)} MB)</span></span><button type="button" disabled={busy} aria-label={ar?"إزالة الملف":"Remove file"} onClick={()=>setFiles(old=>old.filter((_,j)=>j!==i))}>×</button></li>)}</ul>}
 <label className="block text-sm">{ar?"اسم العمل":"Title"}<input className={field+" mt-1"} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} disabled={busy} placeholder={ar?"مثال: AI Podcast":"e.g. AI Podcast"}/></label>
 <label className="block text-sm">{ar?"التصنيف":"Category"}<select className={field+" mt-1"} value={categoryId} onChange={e=>setCategoryId(e.target.value)} disabled={busy}><option value="">{ar?"اختار التصنيف":"Select category"}</option>{categories.map(c=><option key={c.id} value={c.id}>{ar?c.nameAr:c.nameEn}</option>)}</select></label>
 <details className="rounded border border-neutral-800 p-3"><summary className="cursor-pointer text-sm text-neutral-300">{ar?"إعدادات إضافية (اختياري)":"Optional settings"}</summary><div className="mt-3 space-y-3"><label className="block text-sm">{ar?"الوصف":"Description"}<textarea className={field+" mt-1"} value={description} onChange={e=>setDescription(e.target.value)} maxLength={3000} rows={3} disabled={busy}/></label><label className="block text-sm">{ar?"غلاف مخصص (الغلاف تلقائي افتراضيًا)":"Custom cover (automatic by default)"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e=>setCover(e.target.files?.[0]??null)} className="mt-2 block w-full text-xs"/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={featured} onChange={e=>setFeatured(e.target.checked)} disabled={busy}/>{ar?"تثبيت في أول أعمال الصفحة الرئيسية":"Pin to top of homepage works"}</label></div></details>
 {ready===false&&<p className="text-sm text-orange-300">{ar?"التخزين غير جاهز في هذه النسخة.":"Storage is not ready for this deployment."}</p>}
 {busy&&<div aria-live="polite"><p className="break-all text-sm">{status} — {progress}%</p><progress className="w-full accent-orange-500" value={progress} max={100}/></div>}
 {message&&<p role="alert" className="text-sm text-red-300">{message}</p>}
 <div className="flex flex-wrap gap-2"><button type="button" className="btn-primary flex-1" disabled={busy||ready!==true||!files.length||!title.trim()||!categoryId} onClick={()=>void submit(true)}>{ar?"رفع ونشر":"Upload & publish"}</button><button type="button" className="btn-secondary" disabled={busy||ready!==true||!files.length||!title.trim()||!categoryId} onClick={()=>void submit(false)}>{ar?"حفظ كمسودة":"Save draft"}</button><button type="button" className="btn-secondary" disabled={busy} onClick={onCancel}>{ar?"إلغاء":"Cancel"}</button></div>
 </section>;
}
