"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
export default function AssistantLink({ar}:{ar:boolean}){
 const p=usePathname();
 if(!p||/^\/(?:admin|assistant|book|quote|hours|portfolio\/upload)(?:\/|$)/.test(p))return null;
 return <Link href={ar?"/assistant?lang=ar":"/assistant?lang=en"} className="fixed bottom-20 left-5 z-40 flex min-h-12 items-center gap-2 rounded-full border border-orange-400/60 bg-neutral-950 px-3 py-2 text-sm font-bold text-orange-200 shadow-xl hover:bg-neutral-800 focus-visible:outline focus-visible:outline-orange-400" aria-label={ar?"مساعد VOCK":"VOCK Assistant"}><span aria-hidden="true" className="text-xl">✦</span><span>{ar?"مساعد VOCK":"VOCK Assistant"}</span></Link>
}
