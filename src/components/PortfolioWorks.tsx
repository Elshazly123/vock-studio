import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { Locale } from "@/lib/i18n";
import { coverPath, projectVideo, type projectSelect } from "@/lib/portfolio";
import PortfolioPlayer from "./PortfolioPlayer";
import PortfolioViewImage from "./PortfolioViewImage";
import {groupPortfolio,splitPortfolioFormat,projectFormat} from "@/lib/portfolio-display";
import {HOME_CORE_CATEGORIES} from "@/lib/portfolio-homepage";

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

const homeCategoryCopy={
 podcast:{en:"Podcasts",ar:"بودكاست",enDetail:"Studio conversations, captured with care.",arDetail:"حوارات بتصوير وإضاءة احترافية.",number:"01"},
 reels:{en:"Reels",ar:"ريلز",enDetail:"Vertical stories made for mobile.",arDetail:"محتوى رأسي مصمم للسوشيال ميديا.",number:"02"},
 photography:{en:"Photography",ar:"تصوير فوتوغرافي",enDetail:"Still images, with attention to every detail.",arDetail:"صور تبرز كل تفصيلة في المشهد.",number:"03"},
} as const;

export function HomepageWork({ featured, showreel, availableCategories, locale }: { featured: Project[]; showreel: Project | null; availableCategories:string[]; locale: Locale }) {
  const ar=locale==="ar",strings=portfolioCopy[locale];
  const shown=featured.filter(p=>p.id!==showreel?.id);
  const groups=groupPortfolio(shown);
  const ordered=[...groups].sort((a,b)=>{
    const order=(slug:string)=>{const i=HOME_CORE_CATEGORIES.findIndex(x=>x===slug);return i<0?HOME_CORE_CATEGORIES.length:i;};
    return order(a.category.slug)-order(b.category.slug);
  });
  return <section id="home-portfolio" aria-labelledby="home-portfolio-title" className="border-y border-neutral-800 bg-[#110e0c]">
    <div className="portfolio-shell space-y-10 py-14 sm:space-y-14 sm:py-20">
      <header className="flex flex-wrap items-end justify-between gap-5 border-b border-neutral-800 pb-7">
        <div className="max-w-2xl">
          <p className="mb-3 font-mono text-xs uppercase tracking-[0.28em] text-orange-400">VOCK / PORTFOLIO</p>
          <h2 id="home-portfolio-title" className="portfolio-display text-4xl sm:text-6xl">{strings.title}</h2>
          <p className="mt-3 text-sm leading-relaxed text-neutral-400 sm:text-base">{ar?"شاهد أساليبنا في تصوير البودكاست والريلز والصور. اختار نوع العمل واستكشف المشاريع.":"Explore our approach to podcasts, reels and photography. Choose a format and discover the work."}</p>
        </div>
        <Link className="btn-secondary" href="/portfolio">{strings.explore} <span aria-hidden="true">{ar?"←":"→"}</span></Link>
      </header>
      <nav aria-label={ar?"أقسام الأعمال الرئيسية":"Featured portfolio categories"} className="grid gap-3 sm:grid-cols-3">
        {HOME_CORE_CATEGORIES.map(slug=>{
          const copy=homeCategoryCopy[slug];
          const hasWork=availableCategories.includes(slug);
          return <Link key={slug} href={hasWork?`/portfolio?category=${slug}`:"/sets"} className="group rounded-lg border border-[#3a2b23] bg-[#191410] p-5 transition hover:border-orange-500 focus-visible:border-orange-500">
            <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs text-orange-400">{copy.number}</span><span aria-hidden="true" className="text-orange-400">{ar?"←":"→"}</span></div>
            <h3 className="mt-3 text-xl font-semibold text-neutral-50">{ar?copy.ar:copy.en}</h3>
            <p className="mt-2 text-sm text-neutral-400">{ar?copy.arDetail:copy.enDetail}</p>
            <p className="mt-4 text-xs font-medium text-orange-300">{hasWork?(ar?"استكشف الأعمال":"Explore work"):(ar?"احجز جلسة":"Book a session")}</p>
          </Link>;
        })}
      </nav>
      {showreel&&<section aria-label={strings.reel} className="grid items-center gap-5 rounded-xl border border-neutral-800 bg-black/30 p-4 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className={`relative mx-auto w-full overflow-hidden rounded-lg bg-black ${showreel.orientation==="portrait"?"max-w-[18rem] aspect-[9/16]":"aspect-video"}`}>
          <ProjectCover project={showreel}/><ProjectPlay project={showreel} locale={locale}/>
        </div>
        <div><p className="font-mono text-xs uppercase tracking-widest text-orange-400">{strings.reel}</p>
          <h3 className="portfolio-display mt-2 break-words text-3xl">{projectText(showreel,locale).title}</h3>
          <Link className="mt-4 inline-flex text-sm text-orange-300 hover:underline" href={`/portfolio/${showreel.slug}`}>{ar?"تفاصيل العمل":"Project details"}</Link>
        </div>
      </section>}
      {ordered.map(group=>{
        const {wide,vertical}=splitPortfolioFormat(group.projects);
        const title=ar?group.category.nameAr:group.category.nameEn;
        return <section key={group.category.id} aria-label={title} className="space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-4">
            <h3 className="portfolio-display text-2xl sm:text-4xl">{title}</h3>
            <Link href={`/portfolio?category=${encodeURIComponent(group.category.slug)}`} className="text-sm font-medium text-orange-300 hover:underline">{ar?"كل أعمال القسم":"View collection"} <span aria-hidden="true">{ar?"←":"→"}</span></Link>
          </header>
          {!!wide.length&&<WorkGrid projects={wide} locale={locale} layout="wide"/>}
          {!!vertical.length&&<WorkGrid projects={vertical} locale={locale} layout="vertical"/>}
        </section>;
      })}
      {!shown.length&&!showreel&&<p className="text-sm text-neutral-400">{ar?"نعرض أعمالنا هنا فور نشرها. يمكنك الآن استكشاف السيتات وحجز جلسة التصوير.":"Published work will appear here. Explore the studio sets and book a session in the meantime."}</p>}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-800 pt-7">
        <div><p className="text-xl font-semibold text-neutral-100">{ar?"خلّي مشروعك هو العمل القادم":"Make your next project with VOCK"}</p><p className="mt-1 text-sm text-neutral-400">{ar?"اختار السيت والموعد المناسبين ليك.":"Choose the set and time that work for you."}</p></div>
        <Link className="btn-primary" href="/sets">{strings.booking}</Link>
      </div>
    </div>
  </section>;
}
