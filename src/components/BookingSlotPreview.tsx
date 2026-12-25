"use client";
import {useState} from "react";
import {previewAdminAvailability} from "@/lib/admin-actions";
type Props={setId:string;date:string;startTime:string;hours:number;excludeBookingId?:string;disabled?:boolean};
export default function BookingSlotPreview(props:Props){
 // Remount the result whenever any scheduling field changes; old replies
 // cannot be displayed for a newly selected time.
 return <Check key={JSON.stringify([props.setId,props.date,props.startTime,props.hours,props.excludeBookingId])} {...props}/>;
}
function Check({disabled,...input}:Props){
 const [busy,setBusy]=useState(false),[result,setResult]=useState<Awaited<ReturnType<typeof previewAdminAvailability>>|null>(null),[err,setErr]=useState(false);
 async function verify(){
  setBusy(true);setResult(null);setErr(false);
  try{setResult(await previewAdminAvailability(input))}catch{setErr(true)}finally{setBusy(false)}
 }
 return <div className="my-3 rounded border border-neutral-700 bg-neutral-950 p-3 text-sm space-y-2">
  <button type="button" className="btn-secondary" disabled={disabled||busy||!input.setId||!input.date||!input.startTime||!Number.isInteger(input.hours)||input.hours<1||input.hours>24} onClick={()=>void verify()}>{busy?"جاري التحقق...":"تحقق من إتاحة الموعد"}</button>
  {err&&<p role="alert" className="text-red-300">تعذر التحقق، حاول مرة أخرى.</p>}
  {result&&<p role="status" className={result.available?"text-green-300":"text-red-300"}>{result.available?"الموعد متاح عند آخر تحقق.":result.reason}{result.historical&&" · موعد سابق (التسجيل الإداري فقط)."}</p>}
  <p className="text-xs text-neutral-400">التحقق لا يحجز الموعد. الإتاحة تُراجع مرة أخرى عند الحفظ.</p>
 </div>;
}
