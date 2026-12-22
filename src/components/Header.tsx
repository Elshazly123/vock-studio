"use client";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {useEffect,useState} from "react";
import LanguageSwitcher from "./LanguageSwitcher";
import FestiveHat from "./FestiveHat";
import {t,type Locale} from "@/lib/i18n";

export default function Header({locale}:{locale:Locale}){
 const s=t(locale),ar=locale==="ar",path=usePathname()??"/";
 const [pinned,setPinned]=useState(false);
 useEffect(()=>{const update=()=>setPinned(window.scrollY>16);update();window.addEventListener("scroll",update,{passive:true});return()=>window.removeEventListener("scroll",update)},[]);
 const links=[{href:"/portfolio",label:ar?"أعمالنا":"Portfolio"},{href:"/sets",label:s.nav_sets},{href:"/pricing",label:s.nav_pricing}];
 return <header className="vock-site-header" data-vock-pinned={pinned?"yes":undefined} data-vock-home={path==="/"?"yes":undefined}>
  <div className="vock-header-inner">
   <Link href="/" className="vock-header-brand" aria-label="VOCK Studio" aria-current={path==="/"?"page":undefined}>
    <span dir="ltr" className="font-black tracking-tighter text-2xl text-neutral-50 vock-festive-wordmark">VOCK<span className="text-orange-500">©</span><FestiveHat variant="logo"/></span>
    <span dir="ltr" className="vock-header-tag font-mono">Visual Output Creators Kingdom</span>
   </Link>
   <nav aria-label={ar?"القائمة الرئيسية":"Main navigation"} className="vock-header-nav">
    {links.map(link=><Link key={link.href} href={link.href} aria-current={path===link.href||path.startsWith(link.href+"/")?"page":undefined} className="vock-header-link">{link.label}</Link>)}
    <Link href="/sets" className="btn-primary vock-header-book">{s.nav_book}</Link>
   </nav>
   <div className="vock-header-language"><LanguageSwitcher locale={locale}/></div>
  </div>
 </header>;
}
