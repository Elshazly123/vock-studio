import {projectSelect,publicPortfolioWhere} from "@/lib/portfolio";
import {PortfolioCollections} from "@/components/PortfolioWorks";
import {formatEGP} from "@/lib/types";
import { notFound } from "next/navigation";
import {cache} from "react";
import {publicMetadata} from "@/lib/seo";
import Link from "next/link";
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

export default async function SetDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const raw = await readSet((await params).slug);
  if (!raw?.isActive) notFound();
  const set = parseSet(raw);
  const locale = await getLocale();
  const s = t(locale);
  const l = localizeSet(set, locale);

  const rawCategories = await prisma.pricingCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { tiers: { orderBy: { hours: "asc" } } },
  });
  const categories = rawCategories.map(parseCategory);
  const linked=await prisma.studioLink.findMany({where:{location:raw.id}});
  const works=linked.length?await prisma.portfolioProject.findMany({where:{...publicPortfolioWhere(),id:{in:linked.map(l=>l.project)}},select:projectSelect,orderBy:{position:"asc"}}):[];
  const rental=categories.find(c=>c.key==="location");
  const hourly=rental?.tiers.find(t=>t.hours===1);

  return (
    <section className="vock-home-shell py-12">
      <nav className="mb-6 font-mono text-xs text-neutral-500">
        <Link href="/sets" className="hover:text-orange-500">{s.nav_sets}</Link> / <span className="text-neutral-200">{l.name}</span>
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

      {hourly&&rental&&<div className="vock-rental-panel my-6 flex flex-wrap items-center justify-between gap-4"><span>{locale==="ar"?"تأجير اللوكيشن للساعة":"Set rental per hour"} · <strong className="text-orange-300">{formatEGP(hourly.price,locale)}</strong></span><Link href={"/book/"+set.slug+"?categoryId="+encodeURIComponent(rental.id)+"&hours=1"} className="btn-primary">{locale==="ar"?"شوف مواعيد الساعة":"Check one-hour slots"}</Link></div>}
      {works.length>0&&<section className="my-8"><h2 className="mb-5 text-2xl font-bold">{locale==="ar"?"اتصور هنا":"Shot here"}</h2><PortfolioCollections projects={works} locale={locale} selected/></section>}
      <h2 id="packages" className="scroll-mt-28 mb-5 mt-12 font-black tracking-tight text-xl text-neutral-50">{s.packages_title}</h2>
      <BookFromSetPackages setSlug={set.slug} categories={categories} depositPolicy={await getDepositPolicy()} locale={locale} />
    </section>
  );
}
