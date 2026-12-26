import type { Metadata } from "next";
import {publicMetadata} from "@/lib/seo";
import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import { PortfolioCollections, portfolioCopy } from "@/components/PortfolioWorks";
import {servicePages,servicePath} from "@/lib/seo-services";
import {orderedCollections} from "@/lib/portfolio-display";
import { getLocale } from "@/lib/locale";
import { portfolioCategorySelect, projectOrder, projectSelect, publicPortfolioWhere } from "@/lib/portfolio";
import { prisma } from "@/lib/prisma";
import { getContactSettings } from "@/lib/settings";
import { toWhatsappLink,hasStudioWhatsApp } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const locale=await getLocale(),strings=portfolioCopy[locale];
  return publicMetadata("/portfolio",locale==="ar"?"أعمال تصوير بودكاست وريلز وصور في القاهرة":"Podcast, reels & photography portfolio in Cairo",strings.intro,locale);
}

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ category?: string | string[] }> }) {
  const [locale, categories, settings, query] = await Promise.all([
    getLocale(),
    prisma.portfolioCategory.findMany({ where:{projects:{some:publicPortfolioWhere()}}, select: portfolioCategorySelect, orderBy: [{ position: "asc" }, { id: "asc" }] }),
    getContactSettings(),
    searchParams,
  ]);
  const current = categories.find(({ slug }) => slug === query.category);
  const projects = await prisma.portfolioProject.findMany({
    where: { ...publicPortfolioWhere(), ...(current ? { categoryId: current.id } : {}) },
    select: projectSelect, orderBy: [...projectOrder],
  });
  const strings = portfolioCopy[locale];
  const tabs = [{ slug: "", label: strings.all }, ...orderedCollections(categories).map((category) => ({
    slug: category.slug, label: locale === "ar" ? category.nameAr||category.nameEn : category.nameEn||category.nameAr,
  }))];
  return (
    <div className="portfolio-shell portfolio-compact-page" id="portfolio-page">
      <header className="portfolio-masthead border-b border-neutral-800 pb-4 pt-5 sm:pb-5 sm:pt-8">
        <h1 className="portfolio-display vock-page-title">{strings.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-400">{strings.intro}</p>
      </header>
      <nav aria-label={locale==="ar"?"أقسام البورتفوليو":"Portfolio categories"} className="portfolio-category-nav portfolio-compact-tabs my-4 flex gap-2 border-b border-neutral-800 pb-3">
        {tabs.map(({ slug, label }) => {
          const active = slug === (current?.slug ?? "");
          return <Link key={slug} href={localizedPublicPath(slug ? `/portfolio?category=${encodeURIComponent(slug)}` : "/portfolio",locale)}
            aria-current={active ? "page" : undefined} className={`portfolio-filter ${active ? "portfolio-filter-active" : ""}`}>{label}</Link>;
        })}
      </nav>
      {query.category!==undefined&&!current&&<p role="status" className="mb-4 text-sm text-neutral-400">{locale==="ar"?"القسم المطلوب غير متاح حاليًا، بنعرض كل الأعمال المنشورة.":"That collection is not currently available; showing all published work."}</p>}
      {projects.length ? <PortfolioCollections projects={projects} locale={locale} selected={Boolean(current)} />
        : <div className="portfolio-empty"><p>{strings.empty}</p></div>}
      <div className="mt-8 flex flex-wrap gap-3 border-y border-neutral-800 py-5 sm:mt-10">
        <Link className="btn-primary" href={localizedPublicPath("/sets",locale)}>{strings.booking}</Link>
        {hasStudioWhatsApp(settings.whatsappNumber)&&<a className="btn-secondary" href={toWhatsappLink(settings.whatsappNumber)} rel="noreferrer" target="_blank">{strings.contact}</a>}
      </div>
      <nav aria-label={locale==="ar"?"خدمات التصوير":"Studio services"} className="flex flex-wrap gap-x-5 gap-y-2 py-6 text-sm text-neutral-400">
        {servicePages.map(service=><Link className="hover:text-orange-300 hover:underline" key={service.slug} href={servicePath(service.slug,locale)}>{service[locale].name}</Link>)}
      </nav>
    </div>
  );
}
