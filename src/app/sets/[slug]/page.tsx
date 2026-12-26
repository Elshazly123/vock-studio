import {projectSelect,publicPortfolioWhere} from "@/lib/portfolio";
import {PortfolioCollections} from "@/components/PortfolioWorks";
import {formatEGP,depositFor,localizeCategory} from "@/lib/types";
import {publicSessionCategories,resolvePublicPackage,sessionDuration} from "@/lib/public-package-catalog";
import {readContactPackages} from "@/lib/contact-package-catalog";
import {getContactSettings} from "@/lib/settings";
import { notFound } from "next/navigation";
import {cache} from "react";
import {publicMetadata,publicIndexing,breadcrumbData,jsonLd} from "@/lib/seo";
import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import { prisma } from "@/lib/prisma";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { parseSet, parseCategory, localizeSet } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import Gallery from "@/components/Gallery";
import BookFromSetPackages from "@/components/BookFromSetPackages";

export const revalidate = 30;
const readSet=cache((slug:string)=>prisma.set.findUnique({where:{slug}}));
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){
 const [raw,locale]=await Promise.all([readSet((await params).slug),getLocale()]);
 if(!raw?.isActive)return {robots:{index:false,follow:false}};
 const set=parseSet(raw),l=localizeSet(set,locale);
 return publicMetadata("/sets/"+encodeURIComponent(set.slug),locale==="ar"?l.name+" – لوكيشن تصوير بمدينة نصر":l.name+" – Studio set in Nasr City",l.description||(locale==="ar"?"شاهد تفاصيل السيت واحجز موعد التصوير في VOCK Studio.":"Explore this set and book a VOCK Studio session."),locale);
}

export default async function SetDetailPage({ params,searchParams }: { params: Promise<{ slug: string }>;searchParams:Promise<{categoryId?:string|string[];hours?:string|string[]}> }) {
  const raw = await readSet((await params).slug);
  if (!raw?.isActive) notFound();
  const set = parseSet(raw);
  const locale = await getLocale();
  const s = t(locale);
  const l = localizeSet(set, locale);

  const [rawCategories,contactPackages,contact,depositPolicy,query]=await Promise.all([
    prisma.pricingCategory.findMany({where:{isActive:true},orderBy:{sortOrder:"asc"},include:{tiers:{orderBy:{hours:"asc"}}}}),readContactPackages(prisma),getContactSettings(),getDepositPolicy(),searchParams
  ]);
  const categories = publicSessionCategories(rawCategories.map(parseCategory));
  const selection=resolvePublicPackage(categories,query.categoryId,query.hours);
  const hasChoice=query.categoryId!==undefined||query.hours!==undefined;
  const linked=await prisma.studioLink.findMany({where:{location:raw.id}});
  const works=linked.length?await prisma.portfolioProject.findMany({where:{...publicPortfolioWhere(),id:{in:linked.map(l=>l.project)}},select:projectSelect,orderBy:{position:"asc"}}):[];
  const rental=categories.find(c=>c.key==="location");
  const hourly=rental?.tiers.find(t=>t.hours===1);

  return (
    <section className="vock-home-shell py-12">
      {publicIndexing()&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:jsonLd(breadcrumbData([{name:s.nav_sets,path:"/sets"},{name:l.name,path:"/sets/"+set.slug}],locale))}}/>}
      <nav className="mb-6 font-mono text-xs text-neutral-500">
        <Link href={localizedPublicPath("/sets"+(selection?.query??""),locale)} className="hover:text-orange-500">{s.nav_sets}</Link> / <span className="text-neutral-200">{l.name}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Gallery images={set.images} alt={l.name} locale={locale} />
        </div>
        <div className="vock-set-info lg:col-span-2">
          <p className="font-mono text-[11px] uppercase tracking-widest text-orange-500">{l.tag}</p>
          <h1 className="mt-3 font-black tracking-tight text-3xl sm:text-4xl text-neutral-50">{l.name}</h1>
          <p className="mt-1 text-sm text-neutral-400">{set.address}</p>
          <p className="mt-4 text-sm leading-relaxed text-neutral-300">{l.description}</p>
          {l.amenities.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {l.amenities.map((a) => (
                <span key={a} className="rounded-sm border border-neutral-800 px-3 py-1 text-xs text-neutral-300">
                  {a}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {selection&&<div id="booking-options" className="scroll-mt-28 vock-rental-panel my-6 flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs text-neutral-400">{locale==="ar"?"الباقة المختارة":"Selected package"}</p><strong className="text-orange-300">{localizeCategory(selection.category,locale).label} · {sessionDuration(selection.tier.hours,locale)} · {formatEGP(selection.tier.price,locale)}</strong><p className="text-sm text-neutral-300">{locale==="ar"?"العربون: ":"Deposit: "}{formatEGP(depositFor(selection.tier.price,selection.category.key,depositPolicy),locale)}</p></div><Link href={"/book/"+set.slug+selection.query} className="btn-primary">{locale==="ar"?"كمل حجز نفس الباقة":"Continue with selected package"}</Link><Link href={localizedPublicPath("/pricing",locale)} className="text-sm text-orange-300 underline">{locale==="ar"?"تغيير الباقة":"Change package"}</Link></div>}
      {hasChoice&&!selection&&<p role="status" className="my-5 text-sm text-orange-200">{locale==="ar"?"الباقة لم تعد متاحة. اختار من الباقات الحالية أسفل الصفحة.":"That package is no longer available. Choose a current package below."}</p>}
      {!selection&&hourly&&rental&&<div className="vock-rental-panel my-6 flex flex-wrap items-center justify-between gap-4"><span>{locale==="ar"?"تأجير اللوكيشن للساعة":"Set rental per hour"} · <strong className="text-orange-300">{formatEGP(hourly.price,locale)}</strong></span><Link href={"/book/"+set.slug+"?categoryId="+encodeURIComponent(rental.id)+"&hours=1"} className="btn-primary">{locale==="ar"?"شوف مواعيد الساعة":"Check one-hour slots"}</Link></div>}
      {works.length>0&&<section className="my-8"><h2 className="mb-5 text-2xl font-bold">{locale==="ar"?"اتصور هنا":"Shot here"}</h2><PortfolioCollections projects={works} locale={locale} selected/></section>}
      {!selection&&<div id="booking-options" className="scroll-mt-28"/>}
      <h2 id="packages" className="scroll-mt-28 mb-5 mt-12 font-black tracking-tight text-xl text-neutral-50">{s.packages_title}</h2>
      <BookFromSetPackages setSlug={set.slug} categories={categories} depositPolicy={depositPolicy} locale={locale} contactPackages={contactPackages.filter(p=>categories.some(c=>c.key===p.serviceKey))} whatsappNumber={contact.whatsappNumber} setName={l.name} initialCategoryKey={selection?.category.key} />
    </section>
  );
}
