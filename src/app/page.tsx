import Watch from "@/components/Watch";
import {prisma} from "@/lib/prisma";
import {servicePages,servicePath} from "@/lib/seo-services";
import { HomepageWork } from "@/components/PortfolioWorks";
import {publicMetadata} from "@/lib/seo";
import { getHomepagePortfolio } from "@/lib/portfolio";
import { publicCatalogUrl } from "@/lib/catalog-blob-policy";
import { isLegacyHeroMediaPath } from "@/lib/legacy-hero-media";
import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import Image from "next/image";
import { getPublicCatalog } from "@/lib/public-catalog";
import { toWhatsappLink } from "@/lib/types";
import HomePackagePreview from "@/components/HomePackagePreview";
import {getHomePricing} from "@/lib/home-pricing";
import { getHomeSettings } from "@/lib/settings";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import HomeSetGallery from "@/components/HomeSetGallery";
import InstagramFeed from "@/components/InstagramFeed";
import ContentRail from "@/components/ContentRail";
import {getInstagramCovers} from "@/lib/instagram-showcase-store";
import {instagramCards,instagramProfile} from "@/lib/instagram-showcase";
import CinematicHeroMedia from "@/components/CinematicHeroMedia";
import HomeMotion from "@/components/HomeMotion";
import HeroMotionLab from "@/components/HeroMotionLab";
import {heroLabCatalogPhotos} from "@/lib/hero-lab";
import {getHeroMotion} from "@/lib/hero-motion-store";
import {DEFAULT_HERO_MOTION,selectHeroMedia} from "@/lib/hero-motion-settings";
import {activeSeasonCampaign,seasonHeroAttributes} from "@/lib/seasonal-campaign";
import {getSeasonCampaign} from "@/lib/seasonal-campaign-store";
import type {CSSProperties} from "react";
import {NewYearAtmosphere,NewYearEyebrow,SeasonSeam} from "@/components/NewYearSeason";
import "./new-year-season.css";

export const revalidate = 30;
export async function generateMetadata(){const locale=await getLocale();return publicMetadata("/",locale==="ar"?"استوديو تصوير وبودكاست في مدينة نصر، القاهرة":"Photography & podcast studio in Nasr City, Cairo",locale==="ar"?"احجز سيت تصوير في VOCK Studio بمدينة نصر. شاهد أعمال البودكاست والريلز والتصوير الفوتوغرافي، وراجع الباقات والأسعار والمواعيد.":"Book a VOCK Studio set in Nasr City. Explore podcast, reels and photography projects, compare packages and check availability.",locale);}

export default async function HomePage({searchParams}:{searchParams:Promise<{season?:string|string[];motion?:string|string[]}>}) {
  const params=await searchParams;
  const preview=process.env.VERCEL_ENV==="preview";
  const [sets,settings,work,locale,stories,savedMotion,instagramCovers,homePricing,savedSeason]=await Promise.all([
    getPublicCatalog(),
    getHomeSettings(),getHomepagePortfolio(),getLocale(),
    prisma.studioShowcase.findMany({where:{published:true},orderBy:{key:"asc"},take:12}),getHeroMotion(),getInstagramCovers(),getHomePricing(),getSeasonCampaign()
  ]);
  const seasonal=activeSeasonCampaign(savedSeason,Date.now(),preview,params.season);
  const seasonPreviewMotion=!!seasonal&&preview&&params.motion==="on";
  const frames=settings.heroImages.length ? settings.heroImages.slice(0,6) : (process.env.VERCEL_ENV==="preview" ? Array.from({length:6},(_,i)=>"/images/hero/scene-"+(i+1)+".jpg") : sets.flatMap(st=>st.images).slice(0,6));
  const heroVideo=settings.heroVideoUrl&&/\.(mp4|webm)(\?|$)/i.test(settings.heroVideoUrl)?settings.heroVideoUrl:null;
  const ar=locale==="ar";
  const config={...(savedMotion??DEFAULT_HERO_MOTION),mode:"depth" as const};
  const labPhotos=selectHeroMedia(config,heroLabCatalogPhotos(sets),settings.heroImages.length?settings.heroImages:frames);
  const heroFrames=(items:string[])=>items.map(src=>({src,unoptimized:publicCatalogUrl(src)||isLegacyHeroMediaPath(src)||src.startsWith("data:")}));
  const s = t(locale);
  const studioPhoto=sets.find(set=>set.slug==="classic-library")?.images[1]??sets.find(set=>set.images.length>1)?.images[1]??sets.find(set=>set.images.length)?.images[0];
  const serviceDetails=ar?["حلقات وحوارات","محتوى سوشيال ميديا","بورتريه ومحتوى براند","سيتات جاهزة بالساعة"]:["Episodes & interviews","Short-form social content","Portraits & brand imagery","Ready-to-shoot sets by the hour"];
  const serviceSetSlugs=["green-podcast","black-office","beige-lounge","classic-library"];
  const mapsSrc = "https://maps.google.com/maps?q=" + encodeURIComponent(settings.address) + "&output=embed";

  return (
    <>
      {labPhotos.length>=2?<HeroMotionLab campaign={seasonal} seasonPreviewMotion={seasonPreviewMotion} config={config} allowPreviewMotion={process.env.VERCEL_ENV==="preview"} frames={heroFrames(labPhotos)} ar={ar} title1={s.hero_title_1} title2={s.hero_title_2} eyebrow={s.hero_eyebrow} description={s.hero_sub} cta={s.hero_cta}/>:<section className="vock-hero vock-cinematic-hero" {...seasonHeroAttributes(seasonal,seasonPreviewMotion)} style={seasonal?{"--season-accent":seasonal.accent} as CSSProperties:undefined} aria-labelledby="hero-title">
        {seasonal&&<NewYearAtmosphere campaign={seasonal} previewMotion={seasonPreviewMotion}/>} 
        <CinematicHeroMedia frames={frames.map(src=>({src,unoptimized:publicCatalogUrl(src)||isLegacyHeroMediaPath(src)||src.startsWith("data:")}))} videoSrc={heroVideo} ar={ar} staticOnly/>
        <div className="vock-intro vock-cinematic-intro">
          <NewYearEyebrow ar={ar} eyebrow={s.hero_eyebrow} campaign={seasonal}/>
          <h1 id="hero-title">{s.hero_title_1} <span>{s.hero_title_2}</span></h1>
          <p className="mx-auto max-w-xl text-sm leading-7 text-neutral-200 sm:text-lg">{s.hero_sub}</p>
          <div className="vock-hero-actions"><Link href={localizedPublicPath("/sets",locale)} className="btn-primary">{s.hero_cta}</Link>
          <Link href={localizedPublicPath("/portfolio",locale)} className="btn-secondary">{ar?"شاهد أعمالنا":"View work"}</Link></div>
        </div>
      </section>}
      <SeasonSeam campaign={seasonal}/>
      <div className="vock-home-flow vock-editorial-home">
      <HomeMotion />
      <nav className="vock-service-strip" aria-label={ar?"خدماتنا":"Services"}>
        {servicePages.map((service,i)=>{
          const set=sets.find(st=>st.slug===serviceSetSlugs[i]);
          const photo=set?.images[1]??set?.images[0];
          return <Link key={service.slug} href={servicePath(service.slug,locale)} className="vock-service-link">
            {photo&&<span className="vock-service-photo"><Image src={photo} unoptimized={publicCatalogUrl(photo)||photo.startsWith("data:")} fill sizes="88px" alt="" className="object-cover"/></span>}
            <span className="vock-service-text"><span className="vock-service-name">{service[locale].name}</span><span className="vock-service-detail">{serviceDetails[i]}</span></span>
          </Link>
        })}
      </nav>
      <section className="vock-home-shell vock-locations-section" aria-labelledby="home-sets-title">
        <div className="vock-section-heading vock-set-heading" data-vock-reveal><div><h2 id="home-sets-title">{s.pick_your_set}</h2><p>{ar?"اختار الديكور اللي يناسب فكرتك، وشوف تفاصيله قبل الحجز.":"Find the right setting for your story."}</p></div><Link href={localizedPublicPath("/sets",locale)} className="vock-inline-link">{ar?"عرض كل السيتات":"All studio sets"}</Link></div>
        <HomeSetGallery sets={sets} locale={locale} />
      </section>

      <HomepageWork {...work} locale={locale} />
      <HomePackagePreview categories={homePricing} locale={locale}/>
      <section className={"vock-studio-story"+(studioPhoto?" has-studio-photo":"")} aria-labelledby="vock-studio-title" data-vock-reveal>
        <div className="vock-home-shell vock-studio-story-inner">
        {studioPhoto&&<div className="vock-studio-story-photo"><Image src={studioPhoto} unoptimized={publicCatalogUrl(studioPhoto)||studioPhoto.startsWith("data:")} fill sizes="(max-width:760px) 100vw, 50vw" alt={ar?"من داخل استوديو VOCK":"Inside VOCK Studio"} className="object-cover"/></div>}
        <div className="vock-about-copy">
          <h2 id="vock-studio-title">{ar?"جوا VOCK Studio":"Inside VOCK Studio"}</h2>
          <p>{s.about_body}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            {settings.heroVideoUrl&&<Watch url={settings.heroVideoUrl} ar={ar}/>}
            <Link className="btn-secondary" href={localizedPublicPath("/sets",locale)}>{ar?"استكشف الديكورات":"Explore the studio"}</Link>
            <Link className="vock-inline-link self-center" href={localizedPublicPath("/pricing#custom",locale)}>{ar?"اطلب عرض سعر":"Request a quote"}</Link>
          </div>
        </div>
        </div>
      </section>

      <section className="vock-home-shell vock-plan-section" aria-labelledby="vock-plan-title" data-vock-reveal>
        <div className="vock-booking-guide">
          <h2 id="vock-plan-title">{ar?"احجز جلستك":"Book your session"}</h2>
          <ol>
            {[
              { t: s.step1_t, b: s.step1_b },
              { t: s.step2_t, b: s.step2_b },
              { t: s.step3_t, b: s.step3_b },
            ].map((step,i)=><li key={step.t}>
              <span aria-hidden="true">{i+1}</span>
              <div><h3>{step.t}</h3><p>{step.b}</p></div>
            </li>)}
          </ol>
          <div className="vock-booking-actions"><Link href={localizedPublicPath("/sets",locale)} className="btn-primary">{ar?"احجز سيت":"Book a set"}</Link><Link href={localizedPublicPath("/pricing",locale)} className="vock-inline-link">{ar?"قارن الباقات":"Compare packages"}</Link></div>
        </div>

      </section>

      {["client","review","bts"].map(kind=>{
        const list=stories.filter(s=>s.kind===kind);
        const heading=kind==="client"?(ar?"عملاؤنا":"Clients"):kind==="review"?(ar?"آراء العملاء":"Client reviews"):(ar?"من الكواليس":"On set");
        return list.length?<section key={kind} className="vock-home-shell vock-showcase" aria-labelledby={"showcase-"+kind}><div className="vock-section-heading" data-vock-reveal><h2 id={"showcase-"+kind}>{heading}</h2></div><ContentRail ar={ar} label={heading}><ul className="vock-showcase-row">{list.map(item=><li key={item.key} className="vock-showcase-note"><h3>{item.title}</h3>{kind==="review"?<blockquote className="mt-2 break-words">{item.body}</blockquote>:<p className="mt-2 break-words">{item.body}</p>}</li>)}</ul></ContentRail></section>:null;
      })}
      <InstagramFeed posts={instagramCards(settings.instagramPosts,instagramCovers,6)} profile={instagramProfile(settings.instagramUrl)} locale={locale} />

      <section className="vock-home-shell vock-home-faq" data-vock-reveal aria-labelledby="home-faq-title">
        <div className="vock-faq">
        <h2 id="home-faq-title">{ar?"قبل ما تحجز":"Before booking"}</h2>
        <div>
          {[[ar?"إمتى الميعاد يتأكد؟":"When is my slot secured?",s.step3_b],[ar?"هل فيه عميل تاني وقت جلستي؟":"Is the studio shared?",ar?"الاستوديو بيستقبل حجز واحد في نفس الوقت، وبنسيب ساعة تجهيز بين الجلسات.":"One booking at a time, with an hour between sessions."],[ar?"هعرف العربون إزاي؟":"How much is the deposit?",ar?"هتلاقي العربون تحت سعر كل باقة، وبنراجع المبلغ بعد تطبيق الخصم.":"Each package shows the deposit. Discounts are reflected at checkout."]].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </div>
      </section>

      <section className="vock-contact-section" data-vock-reveal>
          <div className="vock-home-shell vock-contact-inner">
            <div>
              <h2 className="font-black tracking-tight text-2xl text-neutral-50">{s.contact_title}</h2>
              <p className="mt-3 text-sm text-neutral-400">{settings.address}</p>
              <a href={toWhatsappLink(settings.whatsappNumber)} target="_blank" rel="noreferrer" className="btn-primary mt-5 inline-flex">
                {s.contact_whatsapp}
              </a>
              <p dir="ltr" className="mt-2 font-mono text-xs text-neutral-500">{settings.whatsappNumber}</p>
            </div>
            <div className="overflow-hidden rounded-sm border border-neutral-800">
              <iframe title="VOCK Studio location" src={mapsSrc} className="h-64 w-full" style={{ border: 0 }} loading="lazy" />
            </div>
          </div>
      </section>
      </div>
    </>
  );
}

