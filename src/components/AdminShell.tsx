"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useEffect,useState,type ReactNode} from "react";
import type {SessionPayload} from "@/lib/auth";
import type {Locale} from "@/lib/i18n";
import {adminNavigation,type AdminSection} from "@/lib/admin-navigation";
import {logout} from "@/lib/admin-actions";
import AdminTools from "./AdminTools";
import ChatWidget from "./ChatWidget";
import BulbulAvatar from "./BulbulAvatar";
import LanguageSwitcher from "./LanguageSwitcher";
import "./admin-v3.css";

export default function AdminShell({user,locale,active,onNavigate,children}:{user:SessionPayload;locale:Locale;active:AdminSection;onNavigate?:(section:AdminSection)=>void;children:ReactNode}){
 const ar=locale==="ar",t=(a:string,b:string)=>ar?a:b,router=useRouter();
 const groups=adminNavigation(user),current=groups.flatMap(g=>g.items).find(i=>i.id===active);
 const [filter,setFilter]=useState(""),[menu,setMenu]=useState(false),[leaving,setLeaving]=useState(false);
 const [logoutError,setLogoutError]=useState(false);
 const [pins,setPins]=useState<AdminSection[]>([]);
 const pinKey="vock-admin-shortcuts-"+user.id;
 const permitted=groups.flatMap(g=>g.items);
 const navLabel=(id:AdminSection,label:string)=>id==="ai"||id==="bulbul"?<span className="bulbul-nav-identity"><BulbulAvatar size={26}/>{label}</span>:label;
 useEffect(()=>{try{const stored=JSON.parse(localStorage.getItem(pinKey)??"[]");if(Array.isArray(stored))setPins(stored.filter((id):id is AdminSection=>permitted.some(p=>p.id===id)).slice(0,5))}catch{}},[pinKey]);
 function togglePin(){if(!current)return;const id=current.id;const next=pins.includes(id)?pins.filter(p=>p!==id):[...pins,id].slice(-5);setPins(next);try{localStorage.setItem(pinKey,JSON.stringify(next))}catch{}}

 const search=filter.trim().toLowerCase();
 const displayed=groups.map(g=>({...g,items:g.items.filter(i=>!search||i.ar.includes(search)||i.en.toLowerCase().includes(search))})).filter(g=>g.items.length);
 function choose(id:AdminSection){setMenu(false);setFilter("");onNavigate?.(id)}
 async function signOut(){setLeaving(true);setLogoutError(false);try{await logout();router.push("/admin/login");router.refresh()}catch{setLeaving(false);setLogoutError(true)}}
 return <div className="vock-admin-shell" dir={ar?"rtl":"ltr"}>
  <aside className="va-sidebar" data-open={menu} id="va-navigation">
   <div className="va-brand"><Link href="/admin" dir="ltr" className="va-wordmark">VOCK<span>©</span></Link><span>Control Center</span></div>
   <div className="va-nav-search"><label className="sr-only" htmlFor="va-section-search">{t("بحث عن قسم","Find a section")}</label><input id="va-section-search" type="search" value={filter} onChange={e=>setFilter(e.target.value)} placeholder={t("ابحث عن قسم…","Find a section…")}/></div>
   <nav aria-label={t("أقسام الإدارة","Administration sections")} className="va-nav">
    {!search&&pins.length>0&&<div className="va-nav-group va-pins"><p>{t("اختصاراتي","My shortcuts")}</p>{pins.map(id=>{const i=permitted.find(d=>d.id===id);if(!i)return null;const label=ar?i.ar:i.en;return i.href||!onNavigate?<Link key={id} href={i.href??"/admin?section="+id} className="va-nav-item" onClick={()=>setMenu(false)}>{navLabel(id,label)}</Link>:<button key={id} className="va-nav-item" onClick={()=>choose(id)}>{navLabel(id,label)}</button>})}</div>}
    {displayed.map(g=><div key={g.en} className="va-nav-group"><p>{ar?g.ar:g.en}</p>{g.items.map(i=>{
      const label=ar?i.ar:i.en,selected=i.id===active,cl="va-nav-item"+(selected?" va-selected":"");
      return i.href||!onNavigate?<Link key={i.id} href={i.href??(i.id==="overview"?"/admin":"/admin?section="+i.id)} className={cl} aria-current={selected?"page":undefined} onClick={()=>{setMenu(false);setFilter("")}}>{navLabel(i.id,label)}</Link>:<button key={i.id} type="button" className={cl} aria-current={selected?"page":undefined} onClick={()=>choose(i.id)}>{navLabel(i.id,label)}</button>
    })}</div>)}
    {!displayed.length&&<p className="va-muted">{t("لا توجد أقسام مطابقة","No matching sections")}</p>}
   </nav>
   <div className="va-sidebar-footer"><span className="va-account-avatar" aria-hidden="true">{user.name.trim().slice(0,1).toUpperCase()}</span><div className="va-account-label"><strong dir="auto">{user.name}</strong><small>{user.isOwner?t("صاحب الحساب","Owner"):t("فريق العمل","Team member")}</small></div><button type="button" onClick={signOut} disabled={leaving} className="va-logout">{t("خروج","Sign out")}</button></div>
   {logoutError&&<p className="va-error" role="alert">{t("تعذر تسجيل الخروج، حاول مرة أخرى.","Sign out failed. Retry.")}</p>}
  </aside>
  <div className="va-workspace">
   <header className="va-topbar"><div className="va-heading"><button type="button" className="va-menu" aria-expanded={menu} aria-controls="va-navigation" onClick={()=>setMenu(x=>!x)}>{menu?t("إغلاق القائمة","Close menu"):t("القائمة","Menu")}</button><div><span>{t("لوحة الإدارة","Control Center")}</span><strong>{current?(ar?current.ar:current.en):t("نظرة عامة","Overview")}</strong></div></div><div className="va-top-actions"><AdminTools user={user} locale={locale}/>{current&&<button type="button" className="va-top-tool va-pin-btn" aria-pressed={pins.includes(current.id)} onClick={togglePin}>{pins.includes(current.id)?t("إزالة الاختصار","Unpin"):t("تثبيت القسم","Pin section")}</button>}<LanguageSwitcher locale={locale}/><Link className="va-link-button" href="/admin/account">{t("حسابي","My account")}</Link></div></header>
   <div className="va-main" onKeyDown={e=>{if(e.key==="Escape")setMenu(false)}}>{children}</div>
  </div>
  {user.isOwner&&<ChatWidget ar={ar} owner key={user.id}/>}
 </div>
}

