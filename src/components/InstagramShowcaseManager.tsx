"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {type Locale} from "@/lib/i18n";
import {normalizeInstagramPostUrl,INSTAGRAM_LIMIT,type InstagramCard} from "@/lib/instagram-showcase";
import {loadInstagramShowcaseAdmin,saveInstagramShowcaseLinks,uploadInstagramShowcaseCover,removeInstagramShowcaseCover} from "@/lib/instagram-showcase-actions";

async function compressedCover(file:File){
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>20*1024*1024)throw Error("image");
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement("canvas"),scale=Math.min(1,850/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("canvas");
  ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const q of [.8,.65,.5,.35]){const value=canvas.toDataURL("image/jpeg",q);if(value.length<650000)return value}
  throw Error("size");
 }finally{bitmap.close()}
}
type State={revision:string;posts:InstagramCard[]};
const btn="min-h-10 rounded-md border border-neutral-700 px-3 py-2 text-xs hover:border-orange-500 disabled:opacity-40";
export default function InstagramShowcaseManager({locale}:{locale:Locale}){
 const ar=locale==="ar",tr=(a:string,b:string)=>ar?a:b,router=useRouter();
 const [state,setState]=useState<State|null>(null),[draft,setDraft]=useState<InstagramCard[]>([]);
 const [url,setUrl]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 useEffect(()=>{let active=true;loadInstagramShowcaseAdmin().then(r=>{if(active){setState(r);setDraft(r.posts)}}).catch(()=>{if(active)setError(tr("تعذر تحميل المنشورات","Could not load posts"))});return()=>{active=false}},[locale]);
 const dirty=!!state&&JSON.stringify(state.posts.map(p=>p.url))!==JSON.stringify(draft.map(p=>p.url));
 async function run(action:()=>Promise<State>){
  setBusy(true);setError("");setNotice("");
  try{const result=await action();setState(result);setDraft(result.posts);setNotice(tr("تم الحفظ","Saved"));router.refresh()}
  catch{setError(tr("تعذر الحفظ. راجع الصورة أو الرابط، أو أعد تحميل آخر إعدادات.","Could not save. Check the image or link, or reload the latest settings."))}
  finally{setBusy(false)}
 }
 function add(){
  const clean=normalizeInstagramPostUrl(url);
  if(!clean){setError(tr("أدخل رابط بوست أو ريلز صحيح من إنستجرام.","Enter a valid Instagram post or reel link."));return}
  if(draft.some(p=>p.url===clean)||draft.length>=INSTAGRAM_LIMIT){setError(tr("الرابط موجود بالفعل أو وصلت للحد الأقصى.","Duplicate link or limit reached."));return}
  setDraft(list=>[...list,{url:clean,cover:null}]);setUrl("");setError("");setNotice("");
 }
 function move(i:number,step:number){setDraft(list=>{const at=i+step;if(at<0||at>=list.length)return list;const next=[...list];[next[i],next[at]]=[next[at],next[i]];return next})}
 return <section className="space-y-3 rounded-lg border border-neutral-700 p-4">
  <div><h3 className="font-bold text-neutral-100">{tr("إدارة عرض إنستجرام","Instagram showcase")}</h3><p className="mt-1 text-xs leading-6 text-neutral-400">{tr("أضف لينك البوست واحفظ القائمة، ثم ارفع الغلاف الحقيقي. يظهر أول 12 منشور في صف واحد بالواجهة. لا نرفع الفيديوهات.","Add a post link and save the list, then upload its actual cover. The first 12 posts appear in one row. No videos are uploaded.")}</p></div>
  {!state?<><p role="status" className="text-sm">{error||tr("جاري التحميل…","Loading…")}</p>{error&&<button className={btn} disabled={busy} onClick={()=>void run(loadInstagramShowcaseAdmin)}>{tr("إعادة المحاولة","Retry")}</button>}</>:<>
   <div className="flex flex-wrap gap-2"><input value={url} onChange={e=>setUrl(e.target.value)} dir="ltr" aria-label={tr("رابط المنشور","Post link")} placeholder="https://www.instagram.com/reel/..." className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" disabled={busy}/><button className={btn} disabled={busy||!url.trim()||draft.length>=INSTAGRAM_LIMIT} onClick={add}>{tr("إضافة","Add")}</button></div>
   <div className="space-y-2">{draft.map((post,i)=><div key={post.url} className="flex flex-wrap items-center gap-3 rounded-md border border-neutral-800 bg-neutral-950 p-3">
    <div className="grid h-24 w-20 shrink-0 place-items-center overflow-hidden rounded bg-neutral-800 text-center text-xs text-neutral-400">{post.cover?<img src={post.cover} alt={tr("غلاف المنشور","Post cover")} className="h-full w-full object-cover"/>:tr("بدون غلاف","No cover")}</div>
    <div className="min-w-0 flex-1 space-y-2"><a href={post.url} target="_blank" rel="noreferrer" dir="ltr" className="block truncate text-xs text-orange-300">{post.url}</a>
     <div className="flex flex-wrap gap-2"><button className={btn} disabled={busy||i===0} onClick={()=>move(i,-1)}>{tr("قبل","Earlier")}</button><button className={btn} disabled={busy||i===draft.length-1} onClick={()=>move(i,1)}>{tr("بعد","Later")}</button><button className={btn} disabled={busy} onClick={()=>setDraft(list=>list.filter(p=>p.url!==post.url))}>{tr("حذف من العرض","Remove post")}</button>
     {post.cover&&<button className={btn} disabled={busy||dirty} onClick={()=>void run(()=>removeInstagramShowcaseCover(post.url,state.revision))}>{tr("إزالة الغلاف","Remove cover")}</button>}</div>
     <label className="block text-xs text-neutral-400">{tr("رفع أو استبدال الغلاف (JPG / PNG / WebP)","Upload or replace cover (JPG / PNG / WebP)")}<input type="file" accept="image/jpeg,image/png,image/webp" className="mt-1 block max-w-full text-xs" disabled={busy||dirty} onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void run(async()=>uploadInstagramShowcaseCover(post.url,await compressedCover(file),state.revision))}}/></label>
    </div>
   </div>)}</div>
   {dirty&&<p className="text-xs text-orange-300" role="status">{tr("احفظ قائمة المنشورات قبل رفع الأغلفة.","Save the post list before uploading covers.")}</p>}
   <div className="flex flex-wrap gap-2"><button className="btn-primary" disabled={busy||!dirty} onClick={()=>void run(()=>saveInstagramShowcaseLinks(draft.map(p=>p.url),state.revision))}>{tr("حفظ القائمة والترتيب","Save list and order")}</button><button className={btn} disabled={busy} onClick={()=>void run(loadInstagramShowcaseAdmin)}>{tr("إعادة التحميل","Reload")}</button></div>
  </>}
  {error&&state&&<p role="alert" className="text-sm text-red-400">{error}</p>}
  {notice&&<p role="status" className="text-sm text-green-400">{notice}</p>}
 </section>;
}
