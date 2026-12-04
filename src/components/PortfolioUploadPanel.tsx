"use client";
import {useState,useRef,useEffect} from "react";
import {preparePortfolioUpload,finishPortfolioUpload,removePortfolioAsset,portfolioStorageStatus} from "@/lib/portfolio-asset-actions";
import type {Locale} from "@/lib/i18n";
import {uploadInput} from "@/lib/portfolio-upload-rules";
type Asset={id:string;kind:string;mime:string;readyAt:Date|string|null;deletingAt:Date|string|null;expectedBytes:number;uploadExpiresAt:Date|string};
const errors:Record<string,string>={
"Invalid format or file size.":"صيغة الملف أو حجمه غير مسموح.",
"Portfolio storage is not connected to this environment.":"التخزين غير متصل بالبيئة الحالية.",
"Unpublish the project before changing its media.":"ألغِ نشر المشروع قبل تعديل ملفاته.",
"Maximum one video and twelve assets per project.":"فيديو واحد و12 ملفًا بحد أقصى للمشروع.",
"Unable to authorize upload. Remove the pending item after its upload window expires.":"تعذر تجهيز الرفع. احذف العنصر المعلق بعد انتهاء مهلة الرفع.",
"Media not available.":"الملف غير متاح.",
"Uploaded file is incomplete or its format is invalid.":"الملف غير مكتمل أو صيغته غير صحيحة.",
"Unable to verify the uploaded file. Try finishing again.":"تعذر التحقق من الملف. جرّب إنهاء الرفع مرة أخرى.",
"The upload window is still active. Remove this item when it expires.":"مهلة الرفع ما زالت نشطة. احذف العنصر بعد انتهائها.",
"Unpublish the project first.":"ألغِ نشر المشروع أولًا.",
"Unable to remove the file. Retry from the media list.":"تعذر حذف الملف. حاول مرة أخرى."
};
export function putFile(url:string,file:File,onProgress:(p:number)=>void){
 return new Promise<void>((resolve,reject)=>{
  const xhr=new XMLHttpRequest();xhr.open("PUT",url);xhr.setRequestHeader("Content-Type",file.type);xhr.timeout=30*60*1000;
  xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.round(e.loaded/e.total*100));};
  xhr.onload=()=>xhr.status>=200&&xhr.status<300?resolve():reject(Error("Upload failed"));
  xhr.onerror=()=>reject(Error("Upload failed"));xhr.ontimeout=()=>reject(Error("Upload timed out"));xhr.onabort=()=>reject(Error("Upload cancelled"));xhr.send(file);
 });
}
export default function PortfolioUploadPanel({projectId,assets,published,locale,onRefresh,onClose}:{projectId:string;assets:Asset[];published:boolean;locale:Locale;onRefresh:()=>Promise<void>;onClose:()=>void}){
 const ar=locale==="ar", [ready,setReady]=useState<boolean|null>(null),[files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[progress,setProgress]=useState(0),[label,setLabel]=useState("");
 const lock=useRef(false),picker=useRef<HTMLInputElement>(null);
 useEffect(()=>{let live=true;portfolioStorageStatus().then(v=>{if(live)setReady(v)}).catch(()=>{if(live)setReady(false)});return()=>{live=false};},[]);
 const errorText=(s:string)=>ar?(errors[s]??"تعذر تنفيذ العملية. راجع قائمة الملفات وحاول مرة أخرى."):s;
 async function upload(){
  if(lock.current||!ready||published||!files.length)return;
  const invalid=files.find(f=>!uploadInput.safeParse({projectId,mime:f.type,bytes:f.size}).success);
  if(invalid){setMessage(ar?"ملف غير صالح: "+invalid.name:"Invalid file: "+invalid.name);return;}
  if(assets.length+files.length>12||assets.filter(a=>a.kind==="video").length+files.filter(f=>f.type.startsWith("video/")).length>1){setMessage(errorText("Maximum one video and twelve assets per project."));return;}
  lock.current=true;setBusy(true);setMessage("");
  try{
   for(const [i,f] of files.entries()){
    setLabel((i+1)+"/"+files.length+" — "+f.name);setProgress(0);
    const r=await preparePortfolioUpload({projectId,mime:f.type,bytes:f.size});
    if(!("url" in r)||!r.url||!r.id){setMessage(errorText(r.error??"Upload failed"));break;}
    await putFile(r.url,f,setProgress);
    const result=await finishPortfolioUpload(r.id);if("error" in result){setMessage(errorText(result.error??"Upload failed"));break;}
    setMessage(ar?"تم رفع الملف والتحقق منه.":"File uploaded and verified.");
   }
  }catch{setMessage(ar?"توقف الرفع. راجع الملف المعلق وحاول التحقق منه أو حذفه.":"Upload interrupted. Check the pending item before retrying.")}
  finally{try{await onRefresh();}catch{}setFiles([]);if(picker.current)picker.current.value="";setBusy(false);lock.current=false;}
 }
 async function act(id:string,remove:boolean){
  if(lock.current)return;
  if(remove&&!window.confirm(ar?"حذف الملف من التخزين؟":"Remove file from storage?"))return;
  lock.current=true;setBusy(true);setMessage("");
  try{const r=await (remove?removePortfolioAsset(id):finishPortfolioUpload(id));setMessage("error" in r?errorText(r.error??"Upload failed"):(ar?"تم التحديث.":"Updated."));await onRefresh();}
  catch{setMessage(errorText("Upload failed"));}finally{lock.current=false;setBusy(false);}
 }
 return <section className="card-frame space-y-3 p-4" dir={ar?"rtl":"ltr"}>
 <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">{ar?"ملفات المشروع الأصلية":"Original project files"}</h3><button className="btn-secondary" onClick={onClose} disabled={busy}>{ar?"إغلاق":"Close"}</button></div>
 <p className="text-xs text-neutral-400">{ar?"فيديو MP4 أو WebM حتى 100 ميجابايت، وصور JPG / PNG / WebP حتى 10 ميجابايت لكل صورة. فيديو واحد و12 ملفًا لكل مشروع.":"MP4/WebM up to 100 MB; JPG/PNG/WebP up to 10 MB per image. One video and 12 total files per project."}</p>
 {ready===false&&<p className="text-orange-300 text-sm">{ar?"التخزين غير متصل. اربط Blob الخاص بهذه البيئة أولًا.":"Storage is not connected. Connect this environment's private Blob store first."}</p>}
 {published&&<p className="text-orange-300 text-sm">{ar?"ألغِ نشر المشروع قبل إضافة أو حذف ملفاته.":"Unpublish the project before changing its media."}</p>}
 {!published&&<div className="space-y-2"><input aria-label={ar?"اختيار فيديو أو صور":"Choose video or images"} ref={picker} type="file" multiple accept="video/mp4,video/webm,image/jpeg,image/png,image/webp" className="w-full text-sm" disabled={busy||ready!==true} onChange={e=>setFiles(Array.from(e.target.files??[]))}/><p className="text-xs">{files.length?files.map(f=>f.name).join(" · "):""}</p><button type="button" className="btn-primary" disabled={busy||ready!==true||!files.length} onClick={()=>void upload()}>{ar?"رفع الملفات":"Upload files"}</button></div>}
 {busy&&label&&<div><p className="break-all text-xs">{label} — {progress}%</p><progress className="w-full" max={100} value={progress}/></div>}
 <ul className="grid gap-2 sm:grid-cols-2">{assets.map(a=><li key={a.id} className="rounded border border-neutral-700 p-3">
 {a.readyAt&&(a.kind==="image"?<img src={"/portfolio/media/"+a.id} alt={ar?"صورة المشروع":"Project image"} loading="lazy" className="mb-2 h-28 w-full object-contain"/>:<video src={"/portfolio/media/"+a.id} controls playsInline preload="none" className="mb-2 max-h-36 w-full bg-black"/>)}
 <p className="text-sm">{a.kind==="video"?(ar?"فيديو":"Video"):(ar?"صورة":"Image")} · {(a.expectedBytes/1048576).toFixed(1)} MB</p><p className="text-xs text-neutral-400">{a.deletingAt?(ar?"حذف معلق":"Removal pending"):a.readyAt?(ar?"جاهز":"Ready"):(ar?"رفع معلق":"Upload pending")}</p>
 {!published&&<div className="mt-2 flex flex-wrap gap-2">{!a.readyAt&&!a.deletingAt&&<button className="btn-secondary" disabled={busy||ready!==true} onClick={()=>void act(a.id,false)}>{ar?"التحقق من الرفع":"Finish upload"}</button>}<button className="btn-secondary" disabled={busy||ready!==true} onClick={()=>void act(a.id,true)}>{ar?"حذف":"Remove"}</button></div>}</li>)}</ul>
 {message&&<p className="text-sm text-orange-300" role="status">{message}</p>}
 </section>;
}
