"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
export default function MobileBooking({ar}:{ar:boolean}) {
 const path=usePathname();
 if(!path||!(/^\/$|^\/(sets|portfolio|pricing|services|en\/services)(\/|$)/.test(path))||path.startsWith("/portfolio/upload/"))return null;
 return <div className="mobile-booking"><Link href="/sets" className="btn-primary w-full">{ar?"احجز الآن":"Book now"}</Link></div>;
}
