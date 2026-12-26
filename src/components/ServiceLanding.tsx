import {prisma} from "@/lib/prisma";
import {getDepositPolicy} from "@/lib/deposit-policy";
import {parseCategory} from "@/lib/types";
import {readContactPackages} from "@/lib/contact-package-catalog";
import {publicSessionCategories} from "@/lib/public-package-catalog";
import PricingBrowser from "./PricingBrowser";
import {projectSelect,publicPortfolioWhere} from "@/lib/portfolio";
import {PortfolioCollections} from "./PortfolioWorks";
import Link from "next/link";
import {getContactSettings} from "@/lib/settings";
import {toWhatsappLink,hasStudioWhatsApp} from "@/lib/types";
import {servicePages,servicePath,type ServicePage} from "@/lib/seo-services";
import {jsonLd,publicIndexing,OFFICIAL_ORIGIN,breadcrumbData} from "@/lib/seo";
import type {Locale} from "@/lib/i18n";
import {localizedPublicPath} from "@/lib/public-language";
export function ServiceLinks({locale}:{locale:Locale}){
 const ar=locale==="ar";
 return <section aria-label={ar?"خدمات التصوير":"Studio services"} className="portfolio-shell py-10 sm:py-14">
 <p className="font-mono text-xs uppercase tracking-widest text-orange-400">VOCK / SERVICES</p>
 <h2 className="portfolio-display mt-2 text-3xl">{ar?"خدمات التصوير في مدينة نصر":"Studio services in Nasr City"}</h2>
 <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{servicePages.map(s=><Link key={s.slug} href={servicePath(s.slug,locale)} className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-4 font-semibold hover:border-orange-500">{s[locale].name} <span aria-hidden="true" className="text-orange-400">{ar?"←":"→"}</span></Link>)}</div>
 </section>;
}
export default async function ServiceLanding({service,locale}:{service:ServicePage;locale:Locale}){
 const ar=locale==="ar",copy=service[locale],settings=await getContactSettings();
 const [category,works,policy,contactPackages]=await Promise.all([
  prisma.pricingCategory.findFirst({where:{key:service.category??"location",isActive:true},include:{tiers:{orderBy:{hours:"asc"}}}}),
  service.category?prisma.portfolioProject.findMany({where:{...publicPortfolioWhere(),category:{slug:service.category}},select:projectSelect,take:6,orderBy:{position:"asc"}}):[],
  getDepositPolicy(),readContactPackages(prisma)
 ]);
 const url=OFFICIAL_ORIGIN+servicePath(service.slug,locale);
 return <article lang={locale} dir={ar?"rtl":"ltr"} className="portfolio-shell py-12 sm:py-20">
 {publicIndexing()&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd({"@context":"https://schema.org","@type":"Service",name:copy.name,description:copy.description,url,areaServed:{"@type":"City",name:"Cairo"},provider:{"@type":"LocalBusiness","@id":OFFICIAL_ORIGIN+"/#studio",name:"VOCK Studio"}})}}/>}
 {publicIndexing()&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(breadcrumbData([{name:ar?"الرئيسية":"Home",path:"/"},{name:copy.name,path:servicePath(service.slug,locale)}],locale))}}/>}
 <nav className="flex flex-wrap items-center justify-between gap-3 text-sm text-neutral-400"><Link href={localizedPublicPath("/",locale)}>{ar?"الرئيسية":"Home"}</Link><a href={servicePath(service.slug,ar?"en":"ar")} hrefLang={ar?"en":"ar"} lang={ar?"en":"ar"} className="text-orange-300 underline">{ar?"English":"العربية"}</a></nav>
 <header className="mt-8 border-b border-neutral-800 pb-8"><p className="font-mono text-xs uppercase tracking-widest text-orange-400">VOCK STUDIO / NASR CITY</p><h1 className="portfolio-display mt-4 max-w-3xl text-4xl sm:text-6xl">{copy.title}</h1><p className="mt-5 max-w-2xl leading-relaxed text-neutral-300">{copy.intro}</p>
 <div className="mt-6 flex flex-wrap gap-3"><Link className="btn-primary" href={localizedPublicPath("/sets",locale)}>{ar?"شاهد السيتات واحجز":"Browse sets & book"}</Link><Link className="btn-secondary" href={category?"#packages":localizedPublicPath("/pricing",locale)}>{ar?"الباقات والأسعار":"Packages & pricing"}</Link><Link className="min-h-11 inline-flex items-center text-orange-300 underline text-sm" href={localizedPublicPath("/pricing?service="+encodeURIComponent(service.category??"location")+"#custom",locale)} data-vock-event="quote">{ar?"اطلب عرض سعر":"Request a quote"}</Link></div></header>
 {works.length>0&&<section className="my-8"><PortfolioCollections projects={works} locale={locale} selected/></section>}
 {category&&<section className="my-8" id="packages"><h2 className="mb-4 text-2xl font-bold">{ar?"اختار مدة الجلسة":"Select session duration"}</h2><PricingBrowser categories={publicSessionCategories([parseCategory(category)])} locale={locale} depositPolicy={policy} contactPackages={contactPackages.filter(p=>p.serviceKey===category.key)} whatsappNumber={settings.whatsappNumber}/></section>}
 <section className="mt-8"><h2 className="portfolio-display text-2xl">{ar?"جهّز جلسة التصوير":"Plan your shoot"}</h2><ul className="mt-4 grid gap-3 sm:grid-cols-3">{copy.points.map(point=><li key={point} className="rounded-lg border border-neutral-800 bg-neutral-900/40 p-5 leading-relaxed text-neutral-300">{point}</li>)}</ul></section>
 <section className="mt-10 rounded-lg border border-neutral-800 p-6"><h2 className="portfolio-display text-2xl">{ar?"شاهد أعمالنا والسيتات":"Explore our work and sets"}</h2><p className="mt-3 text-neutral-400">{ar?"شاهد الأعمال المنشورة والتفاصيل الفعلية قبل الحجز. الأسعار والتوافر من نظام الحجز مباشرة.":"Explore published projects and actual studio details before booking. Current prices and availability are provided by the booking system."}</p><div className="mt-4 flex flex-wrap gap-3"><Link className="btn-secondary" href={localizedPublicPath(works.length&&service.category?"/portfolio?category="+service.category:"/portfolio",locale)}>{ar?"معرض الأعمال":"Portfolio"}</Link>{hasStudioWhatsApp(settings.whatsappNumber)&&<a className="btn-secondary" href={toWhatsappLink(settings.whatsappNumber,(ar?"عايز عرض سعر لخدمة ":"Please quote for ")+copy.name)} target="_blank" rel="noreferrer">{ar?"تواصل على واتساب":"Contact on WhatsApp"}</a>}</div></section>
 <section className="mt-10"><h2 className="portfolio-display text-2xl">{ar?"عنوان الاستوديو":"Studio location"}</h2><p className="mt-3 text-neutral-300">{settings.address}</p></section>
 <nav className="mt-10 border-t border-neutral-800 pt-5" aria-label={ar?"خدمات أخرى":"Other services"}>{servicePages.filter(s=>s.slug!==service.slug).map(s=><Link className="me-4 inline-block py-2 text-orange-300 hover:underline" key={s.slug} href={servicePath(s.slug,locale)}>{s[locale].name}</Link>)}</nav>
 </article>;
}
