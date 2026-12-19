"use client";
import {useRef,useState} from "react";
import ContentRail from "./ContentRail";
import {type Locale} from "@/lib/i18n";
import {instagramPostType,type InstagramCard} from "@/lib/instagram-showcase";

export default function InstagramFeed({posts,profile,locale}:{posts:InstagramCard[];profile:string|null;locale:Locale}){
 const ar=locale==="ar";
 const dialog=useRef<HTMLDialogElement>(null);
 const trigger=useRef<HTMLAnchorElement|null>(null);
 const [selected,setSelected]=useState<InstagramCard|null>(null);
 const [failed,setFailed]=useState<Set<string>>(new Set());
 const title=ar?"من إنستجرام":"From Instagram";
 if(!posts.length&&!profile)return null;
 return <section id="instagram-showcase" className="vock-social-section" aria-labelledby="instagram-heading">
  <div className="vock-home-shell">
   <div className="vock-section-heading vock-social-heading" data-vock-reveal>
    <h2 id="instagram-heading">{title}</h2>
    {profile&&<a className="vock-inline-link" href={profile} target="_blank" rel="noreferrer">{ar?"تابعنا على إنستجرام":"Follow on Instagram"}</a>}
   </div>
   {posts.length>0&&<ContentRail kind="instagram" ar={ar} label={title}><ul className="vock-social-row" data-count={Math.min(posts.length,5)}>
    {posts.map((post,index)=>{
     const reel=instagramPostType(post.url)==="video",kind=reel?(ar?"ريلز":"Reel"):(ar?"بوست":"Post");
     const covered=!!post.cover&&!failed.has(post.url);
     const label=reel?(ar?"شاهد الريل":"Watch reel"):(ar?"شاهد البوست":"View post");
     return <li key={post.url} className="vock-social-item">
      <a href={post.url} target="_blank" rel="noreferrer" aria-haspopup="dialog" aria-label={label+" "+(index+1)}
       className="vock-social-card" data-has-cover={covered?"yes":"no"} onClick={e=>{
        if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||!dialog.current||typeof dialog.current.showModal!=="function")return;
        e.preventDefault();trigger.current=e.currentTarget;setSelected(post);dialog.current.showModal();
       }}>
       {covered?<img src={post.cover!} alt="" loading="lazy" decoding="async" onError={()=>setFailed(old=>new Set([...old,post.url]))}/>:<div className="vock-social-placeholder" aria-hidden="true"><span className="vock-social-brand">VOCK<span>©</span></span><span>{kind}</span></div>}
       <div className="vock-social-caption"><span>{label}</span><span className={reel?"vock-social-play":"vock-social-instagram-icon"} aria-hidden="true"/></div>
      </a>
     </li>;
    })}
   </ul></ContentRail>}
  </div>
  <dialog ref={dialog} className="vock-social-dialog" aria-label={ar?"منشور إنستجرام":"Instagram post"} onClose={()=>{setSelected(null);trigger.current?.focus()}}>
   <div className="vock-social-dialog-head">
    <strong>{ar?"منشور إنستجرام":"Instagram post"}</strong>
    <form method="dialog"><button className="btn-secondary" autoFocus>{ar?"إغلاق":"Close"}</button></form>
   </div>
   {selected&&<>
    <a className="vock-inline-link mb-2" href={selected.url} target="_blank" rel="noreferrer">{ar?"فتح المنشور على إنستجرام":"Open original on Instagram"}</a>
    <iframe key={selected.url} src={selected.url+"embed/"} title={ar?"عرض منشور إنستجرام":"Instagram post viewer"} className="vock-social-embed" loading="eager" referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen; encrypted-media" allowFullScreen/>
   </>}
  </dialog>
 </section>;
}
