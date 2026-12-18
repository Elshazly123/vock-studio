import {getContactSettings} from "@/lib/settings";
import {toWhatsappLink} from "@/lib/types";
import {publicMetadata,publicIndexing,OFFICIAL_ORIGIN,jsonLd} from "@/lib/seo";
import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import PortfolioPhotoGallery from "@/components/PortfolioPhotoGallery";
import { notFound } from "next/navigation";
import { ProjectCover, ProjectPlay, portfolioCopy, projectText } from "@/components/PortfolioWorks";
import { getLocale } from "@/lib/locale";
import { canManagePortfolio, coverPath, projectVideo, projectSelect, publicPortfolioWhere,mediaPath } from "@/lib/portfolio";
import { prisma } from "@/lib/prisma";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> };

// Memoize only within this render, including authorization for a private preview.
const getProject = cache(async (slug: string, preview: boolean) => {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  const internal = preview && await canManagePortfolio();
  if (preview && !internal) return null;
  return prisma.portfolioProject.findUnique({
    where: { slug, ...(internal ? {} : publicPortfolioWhere()) }, select: projectSelect,
  });
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const preview = (await searchParams).preview === "1";
  if (preview) return { title: "Portfolio preview", robots: { index: false, follow: false } };
  const [project, locale] = await Promise.all([getProject((await params).slug, false), getLocale()]);
  if (!project) return {};
  const text = projectText(project, locale);
  const canonical = `/portfolio/${project.slug}`;
  return publicMetadata(canonical,text.title+" – "+text.category,text.description||text.category+" | VOCK Studio",locale,{image:project.coverVersion?coverPath(project):undefined});
}

export default async function ProjectPage({ params, searchParams }: Props) {
  const preview = (await searchParams).preview === "1";
  const [project, locale] = await Promise.all([getProject((await params).slug, preview), getLocale()]);
  if (!project) notFound();
  const strings = portfolioCopy[locale];
  const text = projectText(project, locale);
  const source = projectVideo(project);
  const link=await prisma.studioLink.findUnique({where:{project:project.id}});
  const location=link?await prisma.set.findFirst({where:{id:link.location,isActive:true},select:{slug:true,name:true,nameEn:true}}):null;
  const contact=await getContactSettings();
  const photos=project.assets.filter(a=>a.kind==="image").map(a=>mediaPath(a.id));
  const ar=locale==="ar";
  // Protected click-to-play media is not promised as a Google-indexable video.
  const structured=!preview&&publicIndexing()&&project.publishedAt&&{
    "@context":"https://schema.org","@type":"CreativeWork",
    name:text.title,description:text.description||text.category,url:OFFICIAL_ORIGIN+"/portfolio/"+project.slug,
    datePublished:project.publishedAt.toISOString(),creator:{"@id":OFFICIAL_ORIGIN+"/#studio"},
    ...(project.coverVersion?{image:OFFICIAL_ORIGIN+coverPath(project)}:{})
  };
  return (
    <article className="portfolio-shell py-10 sm:py-16">
      {structured && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />}
      <Link className="text-sm text-neutral-300 underline hover:text-orange-400" href="/portfolio">{strings.back}</Link>
      {preview && <p className="mt-5 w-fit rounded-sm border border-orange-500 px-3 py-1 text-sm text-orange-300">{strings.preview}</p>}
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.48fr)] lg:gap-14">
        <div className={`relative w-full overflow-hidden rounded-sm bg-neutral-900 ${project.orientation === "portrait" ? (source?"mx-auto max-w-[22rem] aspect-[9/16]":"mx-auto max-w-[26rem] aspect-[4/5]") : (source?"aspect-video":"aspect-[4/3]")}`}>
          <ProjectCover project={project} className={source?"":"!object-contain"}/>
          <ProjectPlay project={project} locale={locale} />
          {!source&&<PortfolioPhotoGallery photos={photos} title={text.title} ar={ar} overlay/>}
        </div>
        <div className="min-w-0 space-y-4">
          <p className="text-sm font-medium text-orange-400">{text.category}{text.service && text.service !== text.category ? ` · ${text.service}` : ""}</p>
          <h1 className="portfolio-display break-words text-4xl sm:text-6xl">{text.title}</h1>
          {project.client && <p className="break-words text-neutral-300">{project.client}</p>}
          {text.description && <p className="whitespace-pre-line break-words leading-relaxed text-neutral-300">{text.description}</p>}
          {location&&<Link className="btn-primary" href={"/sets/"+location.slug}>{ar?"احجز نفس اللوكيشن":"Book this set"} · {ar?location.name:location.nameEn||location.name}</Link>}
          <a className={location?"btn-secondary":"btn-primary"} href={toWhatsappLink(contact.whatsappNumber,(ar?"حابب أصوّر حاجة زي ":"I'd like a shoot similar to ")+text.title+" · "+OFFICIAL_ORIGIN+"/portfolio/"+project.slug)}>{ar?"اطلب شغل مشابه":"Plan a similar shoot"}</a>
        </div>
      </div>
      {source&&photos.length>0&&<section className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-neutral-800 bg-neutral-900/40 p-6">
        <div><h2 className="portfolio-display text-2xl">{ar?"صور من المشروع":"Project gallery"}</h2><p className="mt-2 text-sm text-neutral-400">{photos.length} {ar?"صور":"photos"}</p></div>
        <PortfolioPhotoGallery photos={photos} title={text.title} ar={ar}/>
      </section>}
    </article>
  );
}
