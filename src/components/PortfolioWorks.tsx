import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import type { Prisma } from "@prisma/client";
import type { Locale } from "@/lib/i18n";
import { coverPath, projectVideo, mediaPath, type projectSelect } from "@/lib/portfolio";
import PortfolioPlayer from "./PortfolioPlayer";
import HoverWorkThumb from "./HoverWorkThumb";
import {hoverVideoUrl} from "@/lib/cinematic-motion";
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
    title: (locale === "ar" ? project.titleAr : project.titleEn) || (locale === "ar" ? project.titleEn : project.titleAr),
    description: (locale === "ar" ? project.descriptionAr : project.descriptionEn) || (locale === "ar" ? project.descriptionEn : project.descriptionAr),
    service: (locale === "ar" ? project.serviceAr : project.serviceEn) || (locale === "ar" ? project.serviceEn : project.serviceAr),
    category: (locale === "ar" ? project.category.nameAr : project.category.nameEn) || (locale === "ar" ? project.category.nameEn : project.category.nameAr),
  };
}

export function ProjectCover({ project, className = "" }: { project: Project; className?: string }) {
  const photo=project.assets.find(a=>a.kind==="image");
  const source=project.coverVersion>0?coverPath(project):photo?mediaPath(photo.id):null;
  const placeholder=<div className="vock-home-cover-fallback h-full w-full" aria-hidden="true"><strong>VOCK<span>©</span></strong></div>;
  return source?<PortfolioViewImage key={source} src={source} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} fallback={placeholder}/>:placeholder;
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
        const previewUrl=hoverVideoUrl(project.assets.find(a=>a.kind==="video"),projectVideo(project));
        return <li key={project.id} className={`portfolio-work ${portrait ? "portfolio-work-portrait" : ""}`}>
          <HoverWorkThumb previewUrl={previewUrl} aspect={video?(portrait?"9 / 16":"16 / 9"):(portrait?"4 / 5":"4 / 3")} className={`vock-collection-thumb relative overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 ${aspect} ${collection?"portfolio-media-card":""}`}>
            <Link href={localizedPublicPath(`/portfolio/${project.slug}`,locale)} aria-label={text.title} className="group absolute inset-0">
              <ProjectCover project={project} className={`${!video?"!object-contain":""} motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.035]`} />
            </Link>
            {(!collection||!video)&& (video||photos>0)&&<div className={`pointer-events-none absolute rounded-full border border-white/15 bg-black/75 font-medium text-white ${collection?"start-2 top-2 px-2 py-0.5 text-[10px]":"start-3 top-3 px-3 py-1 text-xs"}`}>{video?(portrait?"9:16":"16:9"):(locale==="ar"?photos+" صور":photos+" photos")}</div>}
            <ProjectPlay project={project} locale={locale} compact={collection} />
            {!video&&photos>0&&(collection?<PortfolioPhotoGallery photos={project.assets.filter(a=>a.kind==="image").map(a=>mediaPath(a.id))} title={text.title} ar={locale==="ar"} overlay compact/>:<Link href={localizedPublicPath(`/portfolio/${project.slug}`,locale)} className="portfolio-play absolute bottom-4 end-4">{locale==="ar"?"عرض الصور":"View photos"}</Link>)}
          </HoverWorkThumb>
          <div className={collection?"portfolio-compact-caption":"pt-4"}>
            {(!collection||text.service&&text.service!==text.category)&&<p className={`font-medium text-orange-400 ${collection?"truncate text-[11px]":"text-xs"}`}>{collection?text.service:text.category+(text.service&&text.service!==text.category?` · ${text.service}`:"")}</p>}
            <h3 className={`break-words font-semibold leading-tight ${collection?"text-sm":"mt-1 text-xl"}`}>
              <Link className="hover:text-orange-400" href={localizedPublicPath(`/portfolio/${project.slug}`,locale)}>{text.title}</Link>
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
  const title=ar?category.nameAr||category.nameEn:category.nameEn||category.nameAr;
  const copy=collectionCopy[category.slug];
  const remaining=group.projects.length-wide.length-vertical.length;
  const photoGrid=category.slug==="photography";
  return <section key={category.id} aria-label={title} className="portfolio-compact-section space-y-3 sm:space-y-4">
   <header className="portfolio-collection-header flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
    <div className="min-w-0">
     <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><h2 className="portfolio-display text-xl sm:text-2xl">{title}</h2><span className="text-xs text-neutral-500">{group.projects.length} {ar?"أعمال":"projects"}</span></div>
     {copy&&<p className="mt-1 text-xs text-neutral-400">{ar?copy.ar:copy.en}</p>}
    </div>
    {!selected&&<Link href={localizedPublicPath(`/portfolio?category=${encodeURIComponent(category.slug)}`,locale)} aria-label={(ar?"كل أعمال ":"View all ")+title} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-orange-300 hover:underline">{ar?"عرض الكل":"View all"}</Link>}
   </header>
   {!!wide.length&&<WorkGrid projects={wide} locale={locale} layout="wide" collection photoGrid={photoGrid} preview={!selected&&!homepage}/>}
   {!!vertical.length&&<WorkGrid projects={vertical} locale={locale} layout="vertical" collection photoGrid={photoGrid} preview={!selected&&!homepage}/>}
   {remaining>0&&<p className="text-xs text-neutral-500">{ar?`+${remaining} أعمال أخرى داخل القسم`:`+${remaining} more projects in this collection`}</p>}
  </section>;
 })}</div>;
}

export function HomepageWork({ featured, showreel, locale }: { featured: Project[]; showreel: Project | null; locale: Locale }) {
  const strings=portfolioCopy[locale];
  const ar=locale==="ar";
  // The homepage has just one mixed rail; category browsing happens on /portfolio.
  // Include the configured showreel once, retaining all the selected public previews.
  const projects=showreel?[showreel,...featured.filter(p=>p.id!==showreel.id)]:featured;
  if(!projects.length)return null;
  return <section id="home-portfolio" className="vock-home-work" aria-labelledby="home-work-title">
    <div className="vock-home-shell">
      <div className="vock-section-heading" data-vock-reveal>
        <div><h2 id="home-work-title">{strings.title}</h2><p>{ar?"بودكاست، ريلز وتصوير من VOCK.":"Podcast, reels and photography by VOCK."}</p></div>
        <Link className="vock-inline-link" href={localizedPublicPath("/portfolio",locale)}>{ar?"كل الأعمال":"View all work"}</Link>
      </div>
      <ContentRail ar={ar} label={ar?"مختارات من كل أعمالنا":"Selected work"} kind="wide">
        <ul className="vock-home-work-row">
          {projects.map(project=>{
            const text=projectText(project,locale);
            const source=projectVideo(project);
            const video=Boolean(source);
            const asset=project.assets.find(a=>a.kind==="video");
            // Avoid auto-requesting large or third-party videos. Existing click-to-play remains available.
            const previewUrl=hoverVideoUrl(asset,source);
            const portrait=project.orientation==="portrait";
            const reel=project.id===showreel?.id;
            return <li key={project.id} className={(portrait?"vock-home-work-portrait":"vock-home-work-landscape")+(reel?" vock-work-showreel":"")}>
              <HoverWorkThumb previewUrl={previewUrl}>
                <Link href={localizedPublicPath(`/portfolio/${project.slug}`,locale)} aria-label={text.title} className="absolute inset-0 group">
                  {project.coverVersion>0||project.assets.some(a=>a.kind==="image")?<ProjectCover project={project} className="motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.025]" />:<div className="vock-home-cover-fallback" aria-hidden="true"><strong>VOCK<span>©</span></strong><span>{text.category}</span></div>}
                </Link>
                {video&&<ProjectPlay project={project} locale={locale} compact />}
              </HoverWorkThumb>
              <Link href={localizedPublicPath(`/portfolio/${project.slug}`,locale)} className="vock-work-caption">
                <p>{reel?strings.reel:text.category}</p>
                <h3>{text.title}</h3>
              </Link>
            </li>;
          })}
        </ul>
      </ContentRail>
    </div>
  </section>;
}
