import Watch from "@/components/Watch";
import {prisma} from "@/lib/prisma";
import {servicePages,servicePath} from "@/lib/seo-services";
import { HomepageWork } from "@/components/PortfolioWorks";
import {publicMetadata} from "@/lib/seo";
import { getHomepagePortfolio } from "@/lib/portfolio";
import Image from "next/image";
import { publicCatalogUrl } from "@/lib/catalog-blob-policy";
import Link from "next/link";
import { getPublicCatalog } from "@/lib/public-catalog";
import { toWhatsappLink } from "@/lib/types";
import { getHomeSettings } from "@/lib/settings";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import HomeSetGallery from "@/components/HomeSetGallery";
import Reveal from "@/components/Reveal";
import InstagramFeed from "@/components/InstagramFeed";

export const revalidate = 30;
export async function generateMetadata(){const locale=await getLocale();return publicMetadata("/",locale==="ar"?"استوديو تصوير وبودكاست في مدينة نصر، القاهرة":"Photography & podcast studio in Nasr City, Cairo",locale==="ar"?"احجز سيت تصوير في VOCK Studio بمدينة نصر. شاهد أعمال البودكاست والريلز والتصوير الفوتوغرافي، وراجع الباقات والأسعار والمواعيد.":"Book a VOCK Studio set in Nasr City. Explore podcast, reels and photography projects, compare packages and check availability.",locale);}

export default async function HomePage() {
  const [sets,settings,work,locale,stories]=await Promise.all([
    getPublicCatalog(),
    getHomeSettings(),getHomepagePortfolio(),getLocale(),
    prisma.studioShowcase.findMany({where:{published:true},orderBy:{key:"asc"},take:12})
  ]);
  const frames=settings.heroImages.length ? settings.heroImages.slice(0,6) : (process.env.VERCEL_ENV==="preview" ? Array.from({length:6},(_,i)=>"/images/hero/scene-"+(i+1)+".jpg") : sets.flatMap(st=>st.images).slice(0,6));
  const heroVideo=settings.heroVideoUrl&&/\.(mp4|webm)(\?|$)/i.test(settings.heroVideoUrl)?settings.heroVideoUrl:null;
  const ar=locale==="ar";
  const s = t(locale);
  const mapsSrc = "https://maps.google.com/maps?q=" + encodeURIComponent(settings.address) + "&output=embed";

  return (
    <>
      <section className="vock-hero" aria-labelledby="hero-title">
        <div className="vock-film" aria-hidden="true" style={{gridTemplateColumns:`repeat(${Math.max(1,frames.length)}, minmax(0, 1fr))`}}>
          {frames.map((src,i)=><div key={i} className="relative overflow-hidden">
            <Image src={src} unoptimized={publicCatalogUrl(src)||src.startsWith("data:")} alt="" fill sizes="(max-width:640px) 34vw, 17vw" priority={i===2} className="object-cover"/>
          </div>)}
        </div>
        {heroVideo&&<video className="vock-hero-video" src={heroVideo} autoPlay muted loop playsInline preload="metadata" aria-hidden="true"/>}
        <div className="vock-hero-light" aria-hidden="true" />
        <div className="vock-intro">
          <p className="vock-hero-eyebrow font-mono">{s.hero_eyebrow}</p>
          <h1 id="hero-title">{s.hero_title_1} <span>{s.hero_title_2}</span></h1>
          <p className="mx-auto max-w-xl text-sm leading-7 text-neutral-200 sm:text-lg">{s.hero_sub}</p>
          <div className="vock-hero-actions"><Link href="/sets" className="btn-primary">{s.hero_cta} <span aria-hidden="true">{ar?"←":"→"}</span></Link>
          <Link href="/portfolio" className="btn-secondary">{ar?"شاهد أعمالنا":"View work"}</Link></div>
        </div>
      </section>
      <div className="vock-home-flow">
      <nav className="vock-service-strip" aria-label={ar?"خدماتنا":"Services"}>
        {servicePages.map(service=><Link key={service.slug} href={servicePath(service.slug,locale)} className="vock-service-link">
          <span>{service[locale].name}</span><span aria-hidden="true">{ar?"↖":"↗"}</span>
        </Link>)}
      </nav>
      <section className="vock-home-shell vock-locations-section">
        <div className="vock-section-heading"><h2>{s.pick_your_set}</h2><Link href="/sets" className="vock-inline-link">{ar?"عرض كل السيتات":"All studio sets"} <span aria-hidden="true">{ar?"←":"→"}</span></Link></div>
        <HomeSetGallery sets={sets} locale={locale} />
      </section>

      <HomepageWork {...work} locale={locale} />
      <section className="vock-about-section border-t border-neutral-800">
        <Reveal>
          <div className="vock-home-shell py-16">
            <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.about_eyebrow}</p>
            <h2 className="font-black tracking-tight text-3xl sm:text-4xl text-neutral-50">{s.about_title}</h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-neutral-300">{s.about_body}</p>
            <div className="mt-6 flex flex-wrap gap-3">{settings.heroVideoUrl&&<Watch url={settings.heroVideoUrl} ar={ar}/>}<Link className="btn-secondary" href="/pricing#custom">{ar?"اطلب عرض سعر":"Request a quote"}</Link></div>
          </div>
        </Reveal>
      </section>

      <section className="vock-home-shell py-12">
        <Reveal>
          <div className="vock-booking-steps grid gap-3 sm:grid-cols-3">
            {[
              { n: "01", t: s.step1_t, b: s.step1_b },
              { n: "02", t: s.step2_t, b: s.step2_b },
              { n: "03", t: s.step3_t, b: s.step3_b },
            ].map((step) => (
              <div key={step.n} className="vock-step">
                <span className="font-black text-2xl text-orange-500">{step.n}</span>
                <h3 className="mt-2 font-semibold text-neutral-50">{step.t}</h3>
                <p className="mt-1 text-sm text-neutral-400">{step.b}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      <section className="vock-home-shell pb-14">
        <h2 className="mb-6 text-3xl font-bold">{ar?"قبل ما تحجز":"Before booking"}</h2>
        {[[ar?"إمتى الميعاد يتأكد؟":"When is my slot secured?",s.step3_b],[ar?"هل فيه عميل تاني وقت جلستي؟":"Is the studio shared?",ar?"الاستوديو بيستقبل حجز واحد في نفس الوقت، وبنسيب ساعة تجهيز بين الجلسات.":"One booking at a time, with an hour between sessions."],[ar?"هعرف العربون إزاي؟":"How much is the deposit?",ar?"هتلاقي العربون تحت سعر كل باقة، وبنراجع المبلغ بعد تطبيق الخصم.":"Each package shows the deposit. Discounts are reflected at checkout."]].map(([q,a])=><details key={q} className="border-b border-neutral-800 py-4"><summary className="cursor-pointer font-semibold">{q}</summary><p className="mt-2 text-neutral-300">{a}</p></details>)}
        <Link href="/pricing" className="btn-primary mt-6">{ar?"قارن الباقات والأسعار":"Compare packages"}</Link>
      </section>

      {["client","review","bts"].map(kind=>{
        const list=stories.filter(s=>s.kind===kind);
        return list.length?<section key={kind} className="mx-auto max-w-5xl px-5 py-10"><h2 className="mb-6 text-2xl font-bold">{kind==="client"?(ar?"عملاؤنا":"Clients"):kind==="review"?(ar?"آراء العملاء":"Client reviews"):(ar?"من الكواليس":"On set")}</h2><div className="grid gap-5 sm:grid-cols-3">{list.map(s=><article key={s.key} className="border-t border-orange-900 py-5"><h3 className="text-orange-300">{s.title}</h3><p className="mt-2 break-words">{s.body}</p></article>)}</div></section>:null;
      })}
      <InstagramFeed posts={settings.instagramPosts} locale={locale} />

      <section className="border-t border-neutral-800">
        <Reveal>
          <div className="mx-auto grid max-w-5xl gap-8 px-5 py-14 lg:grid-cols-2">
            <div>
              <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.contact_eyebrow}</p>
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
        </Reveal>
      </section>
      </div>
    </>
  );
}
