"use client";
import {useState} from "react";
export default function ShareProject({url,ar}:{url:string;ar:boolean}){
 const [status,setStatus]=useState<"idle"|"copied"|"manual">("idle");
 async function copy(){try{await navigator.clipboard.writeText(url);setStatus("copied");}catch{setStatus("manual");}}
 return <div className="min-w-0"><button type="button" className="btn-secondary min-h-11" onClick={()=>void copy()}>{ar?"نسخ رابط العمل":"Copy project link"}</button>
 {status==="copied"&&<p role="status" className="mt-2 text-sm text-orange-200">{ar?"تم نسخ الرابط":"Link copied"}</p>}
 {status==="manual"&&<label className="mt-2 block text-sm text-neutral-300">{ar?"انسخ الرابط":"Copy this link"}<input readOnly className="mt-1 w-full rounded border border-neutral-700 bg-neutral-950 p-2 text-sm" dir="ltr" value={url} onFocus={e=>e.currentTarget.select()}/></label>}</div>;
}
