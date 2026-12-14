import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { Locale } from "@/lib/i18n";
import { coverPath, projectVideo, type projectSelect } from "@/lib/portfolio";
import PortfolioPlayer from "./PortfolioPlayer";
import PortfolioViewImage from "./PortfolioViewImage";
import {groupPortfolio,splitPortfolioFormat,projectFormat} from "@/lib/portfolio-display";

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

export function ProjectPlay({ project, locale, overlay = true }: { project: Project; locale: Locale; overlay?: boolean }) {
  const source = projectVideo(project);
  const strings = portfolioCopy[locale];
  return source ? <PortfolioPlayer media={source} title={projectText(project, locale).title}
    portrait={project.orientation === "portrait"} label={strings.play} closeLabel={strings.close}
    overlay={overlay} /> : null;
}

export function WorkGrid({ projects, locale, layout="mixed" }: { projects: Project[]; locale: Locale; layout?:"mixed"|"wide"|"vertical" }) {
  return (
    <ul className={`portfolio-grid portfolio-grid-${layout}`}>
      {projects.map((project) => {
        const text = projectText(project, locale);
        const {portrait,photos}=projectFormat(project);
        const video=Boolean(projectVideo(project));
        const aspect=portrait?(video?"aspect-[9/16]":"aspect-[4/5]"):(video?"aspect-video":"aspect-[4/3]");
        return <li key={project.id} className={`portfolio-work ${portrait ? "portfolio-work-portrait" : ""}`}>
          <div className={`relative overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 ${aspect}`}>
            <Link href={`/portfolio/${project.slug}`} aria-label={text.title} className="group absolute inset-0">
              <ProjectCover project={project} className={`${!video?"!object-contain":""} motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.035]`} />
            </Link>
            <div className="pointer-events-none absolute start-3 top-3 rounded-full border border-white/15 bg-black/75 px-3 py-1 text-xs font-medium text-white">{video?(portrait?"9:16":"16:9"):(locale==="ar"?photos+" صور":photos+" photos")}</div>
            <ProjectPlay project={project} locale={locale} />
            {!video&&<Link href={`/portfolio/${project.slug}`} className="portfolio-play absolute bottom-4 end-4">{locale==="ar"?"عرض الصور":"View photos"}</Link>}
          </div>
          <div className="pt-4">
            <p className="text-xs font-medium text-orange-400">{text.category}{text.service && text.service !== text.category ? ` · ${text.service}` : ""}</p>
            <h3 className="mt-1 break-words text-xl font-semibold leading-tight">
              <Link className="hover:text-orange-400" href={`/portfolio/${project.slug}`}>{text.title}</Link>
            </h3>
            {project.client && <p className="mt-1 break-words text-sm text-neutral-400">{project.client}</p>}
          </div>
        </li>;
      })}
    </ul>
  );
}

export function PortfolioCollections({projects,locale}:{projects:Project[];locale:Locale}){
 const ar=locale==="ar";
 return <div className="space-y-14 sm:space-y-20">{groupPortfolio(projects).map(group=>{
  const {wide,vertical}=splitPortfolioFormat(group.projects);
  const title=ar?group.category.nameAr:group.category.nameEn;
  return <section key={group.category.id} aria-label={title} className="space-y-6">
   <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-800 pb-4">
    <h2 className="portfolio-display text-2xl sm:text-4xl">{title}</h2>
    <span className="font-mono text-xs text-neutral-400">{group.projects.length} {ar?"أعمال":"projects"}</span>
   </div>
   {!!wide.length&&<WorkGrid projects={wide} locale={locale} layout="wide"/>}
   {!!vertical.length&&<WorkGrid projects={vertical} locale={locale} layout="vertical"/>}
  </section>;
 })}</div>;
}

export function HomepageWork({ featured, showreel, locale }: { featured: Project[]; showreel: Project | null; locale: Locale }) {
  const strings = portfolioCopy[locale];
  return <section id="home-portfolio" aria-label={strings.title} className="border-y border-neutral-800 bg-[#110e0c]">
    <div className="portfolio-shell space-y-14 py-14 sm:space-y-20 sm:py-20">
      {showreel && <div>
        <h2 className="portfolio-display mb-5 text-3xl sm:text-5xl">{strings.reel}</h2>
        <div className="relative aspect-video overflow-hidden rounded-sm bg-neutral-900">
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
        {featured.length ? <WorkGrid projects={featured} locale={locale} /> : <p className="border-t border-neutral-800 pt-5 text-neutral-400">{strings.empty}</p>}
      </div>
    </div>
  </section>;
}
