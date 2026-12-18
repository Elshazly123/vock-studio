"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
export default function MobileBooking({ar}:{ar:boolean}) {
 const path=usePathname();
 if(!path||!(/^\/$|^\/(sets|portfolio|pricing|services|en\/services)(\/|$)/.test(path))||path.startsWith("/portfolio/upload/"))return null;
 if(path==="/sets")return null;
 const href=path.startsWith("/sets/")?"#packages":path==="/pricing"?"#prices":"/sets";
 return <div className="mobile-booking"><Link href={href} className="btn-primary w-full">{href.startsWith("#")?(ar?"اختار الباقة":"Choose package"):(ar?"احجز الآن":"Book now")}</Link></div>;
}
