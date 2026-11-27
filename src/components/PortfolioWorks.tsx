import Link from "next/link";
import type { Prisma } from "@prisma/client";
import type { Locale } from "@/lib/i18n";
import { coverPath, portfolioVideo, type projectSelect } from "@/lib/portfolio";
import PortfolioPlayer from "./PortfolioPlayer";

export type Project = Prisma.PortfolioProjectGetPayload<{ select: typeof projectSelect }>;

export const portfolioCopy = {
  en: {
    portfolio: "Portfolio", title: "Selected work", intro: "Commercial films, reels, podcasts and photography from VOCK Studio.",
    all: "All Works", empty: "No published projects in this collection yet.", explore: "Explore our work",
    reel: "Studio showreel", play: "Play video", close: "Close", source: "Open video source",
    booking: "Book a set", contact: "Talk to the studio", back: "Back to portfolio", preview: "Private preview",
  },
  ar: {
    portfolio: "أعمالنا", title: "مختارات من أعمالنا", intro: "أفلام تجارية وريلز وبودكاست وتصوير من استوديو VOCK.",
    all: "كل الأعمال", empty: "لا توجد أعمال منشورة في هذه المجموعة بعد.", explore: "استكشف أعمالنا",
    reel: "عرض الاستوديو", play: "شغّل الفيديو", close: "إغلاق", source: "افتح مصدر الفيديو",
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
    ? <img src={coverPath(project)} alt="" loading="lazy" decoding="async" className={`h-full w-full object-cover ${className}`} />
    : <div className="h-full w-full bg-neutral-900" aria-hidden="true" />;
}

export function ProjectPlay({ project, locale, overlay = true }: { project: Project; locale: Locale; overlay?: boolean }) {
  const source = project.videoUrl && portfolioVideo(project.videoUrl);
  const strings = portfolioCopy[locale];
  return source ? <PortfolioPlayer media={source} title={projectText(project, locale).title}
    portrait={project.orientation === "portrait"} label={strings.play} closeLabel={strings.close} fallbackLabel={strings.source}
    overlay={overlay} /> : null;
}

export function WorkGrid({ projects, locale }: { projects: Project[]; locale: Locale }) {
  return (
    <ul className="portfolio-grid">
      {projects.map((project) => {
        const text = projectText(project, locale);
        const portrait = project.orientation === "portrait";
        return <li key={project.id} className={`portfolio-work ${portrait ? "portfolio-work-portrait" : ""}`}>
          <div className={`relative overflow-hidden rounded-sm bg-neutral-900 ${portrait ? "aspect-[9/16]" : "aspect-video"}`}>
            <Link href={`/portfolio/${project.slug}`} aria-label={text.title} className="group absolute inset-0">
              <ProjectCover project={project} className="motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.035]" />
            </Link>
            <ProjectPlay project={project} locale={locale} />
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

export function HomepageWork({ featured, showreel, locale }: { featured: Project[]; showreel: Project | null; locale: Locale }) {
  const strings = portfolioCopy[locale];
  return <section className="border-y border-neutral-800 bg-[#110e0c]">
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
          <h2 className="portfolio-display text-3xl sm:text-5xl">{strings.title}</h2>
          <Link className="btn-secondary" href="/portfolio">{strings.explore}</Link>
        </div>
        {featured.length ? <WorkGrid projects={featured} locale={locale} /> : <p className="border-t border-neutral-800 pt-5 text-neutral-400">{strings.empty}</p>}
      </div>
    </div>
  </section>;
}
