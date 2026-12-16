"use client";

import { useEffect, useRef, useState } from "react";
import ContentRail from "./ContentRail";
import { t, type Locale } from "@/lib/i18n";

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } };
  }
}

export default function InstagramFeed({ posts, locale }: { posts: string[]; locale: Locale }) {
  const s = t(locale);
  const section=useRef<HTMLElement>(null);
  const [visible,setVisible]=useState(false);
  useEffect(()=>{const el=section.current;if(!el)return;const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:"200px"});observer.observe(el);return()=>observer.disconnect();},[]);

  useEffect(() => {
    if (posts.length === 0 || !visible) return;

    if (window.instgrm) {
      window.instgrm.Embeds.process();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://www.instagram.com/embed.js";
    script.async = true;
    document.body.appendChild(script);
  }, [posts,visible]);

  if (posts.length === 0) return null;

  return (
    <section ref={section} className="border-t border-neutral-800">
      <div className="mx-auto max-w-5xl px-5 py-14">
        <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.instagram_eyebrow}</p>
        <h2 className="mb-6 font-black tracking-tight text-2xl text-neutral-50">{s.instagram_title}</h2>
        <ContentRail kind="instagram" ar={locale==="ar"} label={s.instagram_title}><ul className="vock-card-row">
          {posts.map((url) => (
            <li key={url} className="vock-instagram-card"><blockquote
              className="instagram-media"
              data-instgrm-permalink={url}
              data-instgrm-version="14"
              style={{ margin: 0, width: "100%" }}
            ><a href={url} rel="noreferrer" target="_blank" className="block p-5 text-sm text-orange-300">{locale==="ar"?"شاهد على إنستجرام":"View on Instagram"}</a></blockquote></li>
          ))}
        </ul></ContentRail>
      </div>
    </section>
  );
}
