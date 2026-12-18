import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { Locale } from "@/lib/i18n";
import { coverPath, projectVideo, mediaPath, type projectSelect } from "@/lib/portfolio";
import PortfolioPlayer from "./PortfolioPlayer";
import ContentRail from "./ContentRail";
import PortfolioViewImage from "./PortfolioViewImage";
import PortfolioPhotoGallery from "./PortfolioPhotoGallery";
import {groupPortfolio,collectionPreview,orderedCollections,projectFormat} from "@/lib/portfolio-display";

export type Project = Prisma.PortfolioProjectGetPayload<{ select: typeof projectSelect }>;

export const portfolioCopy = {
  en: {
    portfolio: "Portfolio", title: "Selected work", intro: "Commercial films, reels, podcasts and photography from VOCK Studio.",
    all: "All Works", empty: "No published projects in this collection yet.", explore: "Explore our work",
    reel: "Studio showreel", play: "Play video", close: "Close",
    booking: "Book a set", contact: "Talk to the studio", back: "Back to portfolio", preview: "Private preview",
  },
  ar: {
    portfolio: "أعمالنا", title: "مختارات من أعمالنا", intro: "أفلام تجارية وريلز وبودكاست وتصوير من استوديو VOCK.",
    all: "كل الأعمال", empty: "لا توجد أعمال منشورة في هذه المجموعة بعد.", explore: "استكشف أعمالنا",
    reel: "عرض الاستوديو", play: "شغّل الفيديو", close: "إغلاق",
    booking: "احجز سيت", contact: "تواصل مع الاستوديو", back: "العودة إلى الأعمال", preview: "معاينة خاصة",
  },
} as const;

export function projectText(project: Project, locale: Locale) {
  return {
    title: locale === "ar" ? project.titleAr : project.titleEn,
    description: locale === "ar" ? project.descriptionAr : project.descriptionEn,
    service: locale === "ar" ? project.serviceAr : project.serviceEn,
    category: locale === "ar" ? project.category.nameAr : project.category.nameEn,
  };
}

export function ProjectCover({ project, className = "" }: { project: Project; className?: string }) {
  return project.coverVersion > 0
    ? <PortfolioViewImage src={coverPath(project)} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} />
    : <div className="h-full w-full bg-neutral-900" aria-hidden="true" />;
}

export function ProjectPlay({ project, locale, overlay = true, compact=false }: { project: Project; locale: Locale; overlay?: boolean; compact?:boolean }) {
  const source = projectVideo(project);
  const strings = portfolioCopy[locale];
  return source ? <PortfolioPlayer media={source} title={projectText(project, locale).title}
    portrait={project.orientation === "portrait"} label={strings.play} closeLabel={strings.close}
    overlay={overlay} compact={compact} /> : null;
}

export function WorkGrid({ projects, locale, layout="mixed", collection=false, photoGrid=false, preview=false }: { projects: Project[]; locale: Locale; layout?:"mixed"|"wide"|"vertical";collection?:boolean;photoGrid?:boolean;preview?:boolean }) {
  const cards = (
    <ul className={`portfolio-grid portfolio-grid-${layout} ${collection?"portfolio-collection-grid portfolio-compact-grid":""} ${photoGrid?"portfolio-photo-grid":""} ${preview&&!photoGrid?"vock-card-row":""}`}
      >
      {projects.map((project) => {
        const text = projectText(project, locale);
        const {portrait,photos}=projectFormat(project);
        const video=Boolean(projectVideo(project));
        const aspect=portrait?(video?"aspect-[9/16]":"aspect-[4/5]"):(video?"aspect-video":"aspect-[4/3]");
        return <li key={project.id} className={`portfolio-work ${portrait ? "portfolio-work-portrait" : ""}`}>
          <div className={`relative overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 ${aspect} ${collection?"portfolio-media-card":""}`} data-aspect={video?(portrait?"9:16":"16:9"):(portrait?"4:5":"4:3")}>
            <Link href={`/portfolio/${project.slug}`} aria-label={text.title} className="group absolute inset-0">
              <ProjectCover project={project} className={`${!video?"!object-contain":""} motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.035]`} />
            </Link>
            {(!collection||!video)&&<div className={`pointer-events-none absolute rounded-full border border-white/15 bg-black/75 font-medium text-white ${collection?"start-2 top-2 px-2 py-0.5 text-[10px]":"start-3 top-3 px-3 py-1 text-xs"}`}>{video?(portrait?"9:16":"16:9"):(locale==="ar"?photos+" صور":photos+" photos")}</div>}
            <ProjectPlay project={project} locale={locale} compact={collection} />
            {!video&&(collection&&photos>0?<PortfolioPhotoGallery photos={project.assets.filter(a=>a.kind==="image").map(a=>mediaPath(a.id))} title={text.title} ar={locale==="ar"} overlay compact/>:<Link href={`/portfolio/${project.slug}`} className="portfolio-play absolute bottom-4 end-4">{locale==="ar"?"عرض الصور":"View photos"}</Link>)}
          </div>
          <div className={collection?"portfolio-compact-caption":"pt-4"}>
            {(!collection||text.service&&text.service!==text.category)&&<p className={`font-medium text-orange-400 ${collection?"truncate text-[11px]":"text-xs"}`}>{collection?text.service:text.category+(text.service&&text.service!==text.category?` · ${text.service}`:"")}</p>}
            <h3 className={`break-words font-semibold leading-tight ${collection?"text-sm":"mt-1 text-xl"}`}>
              <Link className="hover:text-orange-400" href={`/portfolio/${project.slug}`}>{text.title}</Link>
            </h3>
            {project.client && <p className={collection?"mt-1 truncate text-xs text-neutral-400":"mt-1 break-words text-sm text-neutral-400"}>{project.client}</p>}
          </div>
        </li>;
      })}
    </ul>
  );
  return preview&&!photoGrid?<ContentRail ar={locale==="ar"} label={locale==="ar"?"معاينة الأعمال":"Project previews"} kind={layout==="vertical"?"vertical":"wide"}>{cards}</ContentRail>:cards;
}

const collectionCopy:Record<string,{en:string;ar:string;format:string}>={
 podcast:{en:"Conversations and episodes",ar:"حوارات وحلقات البودكاست",format:"16:9"},
 reels:{en:"Short-form vertical content",ar:"محتوى رأسي قصير",format:"9:16"},
 photography:{en:"Photo stories and visual details",ar:"جلسات التصوير والتفاصيل البصرية",format:"PHOTO"},
 commercial:{en:"Brand films and commercial work",ar:"أفلام البراندات والأعمال التجارية",format:"16:9"}
};
export function PortfolioCollections({projects,locale,selected=false,homepage=false}:{projects:Project[];locale:Locale;selected?:boolean;homepage?:boolean}){
 const ar=locale==="ar";
 const groups=groupPortfolio(projects);
 const categories=orderedCollections(groups.map(g=>g.category));
 return <div className="space-y-7 sm:space-y-9">{categories.map((category)=>{
  const group=groups.find(g=>g.category.id===category.id)!;
  const {wide,vertical}=collectionPreview(group.projects,category.slug,selected);
  const title=ar?category.nameAr:category.nameEn;
  const copy=collectionCopy[category.slug];
  const remaining=group.projects.length-wide.length-vertical.length;
  const photoGrid=category.slug==="photography";
  return <section key={category.id} aria-label={title} className="portfolio-compact-section space-y-3 sm:space-y-4">
   <header className="portfolio-collection-header flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
    <div className="min-w-0">
     <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><h2 className="portfolio-display text-xl sm:text-2xl">{title}</h2><span className="text-xs text-neutral-500">{group.projects.length} {ar?"أعمال":"projects"}</span></div>
     {copy&&<p className="mt-1 text-xs text-neutral-400">{ar?copy.ar:copy.en}</p>}
    </div>
    {!selected&&<Link href={`/portfolio?category=${encodeURIComponent(category.slug)}`} aria-label={(ar?"كل أعمال ":"View all ")+title} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-orange-300 hover:underline">{ar?"عرض الكل":"View all"} <span aria-hidden="true">{ar?"←":"→"}</span></Link>}
   </header>
   {!!wide.length&&<WorkGrid projects={wide} locale={locale} layout="wide" collection photoGrid={photoGrid} preview={!selected&&!homepage}/>}
   {!!vertical.length&&<WorkGrid projects={vertical} locale={locale} layout="vertical" collection photoGrid={photoGrid} preview={!selected&&!homepage}/>}
   {remaining>0&&<p className="text-xs text-neutral-500">{ar?`+${remaining} أعمال أخرى داخل القسم`:`+${remaining} more projects in this collection`}</p>}
  </section>;
 })}</div>;
}

export function HomepageWork({ featured, showreel, locale }: { featured: Project[]; showreel: Project | null; locale: Locale }) {
  const strings = portfolioCopy[locale];
  return <section id="home-portfolio" aria-label={strings.title} className="border-y border-neutral-800 bg-[#110e0c]">
    <div className="portfolio-shell space-y-8 py-10 sm:space-y-12 sm:py-14">
      {showreel && <div>
        <h2 className="portfolio-display mb-5 text-3xl sm:text-5xl">{strings.reel}</h2>
        <div className="relative mx-auto aspect-video max-w-3xl overflow-hidden rounded-sm bg-neutral-900">
          <ProjectCover project={showreel} />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
          <ProjectPlay project={showreel} locale={locale} />
        </div>
      </div>}
      <div>
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-2 font-mono text-xs uppercase tracking-widest text-orange-400">VOCK / PORTFOLIO</p><h2 className="portfolio-display text-3xl sm:text-5xl">{strings.title}</h2></div>
          <Link className="btn-secondary" href="/portfolio">{strings.explore}</Link>
        </div>
        {featured.length ? <PortfolioCollections projects={featured} locale={locale} homepage /> : <p className="border-t border-neutral-800 pt-5 text-neutral-400">{strings.empty}</p>}
      </div>
    </div>
  </section>;
}
