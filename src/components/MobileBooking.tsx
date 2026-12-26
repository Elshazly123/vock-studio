"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {basePublicPath,localizedPublicPath} from "@/lib/public-language";
export default function MobileBooking({ar}:{ar:boolean}) {
 const rawPath=usePathname(),path=rawPath?basePublicPath(rawPath):null;
 if(!path||!(/^\/$|^\/(sets|portfolio|pricing|services|en\/services)(\/|$)/.test(path))||path.startsWith("/portfolio/upload/"))return null;
 if(path==="/sets")return null;
 const href=path.startsWith("/sets/")?"#booking-options":path==="/pricing"?"#prices":localizedPublicPath("/sets",ar?"ar":"en");
 return <div className="mobile-booking"><Link href={href} className="btn-primary w-full">{href.startsWith("#")?(ar?"الحجز والباقات":"Booking & packages"):(ar?"احجز الآن":"Book now")}</Link></div>;
}
