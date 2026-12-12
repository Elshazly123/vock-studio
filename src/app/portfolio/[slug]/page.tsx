import { isPreview, siteOrigin } from "@/lib/deployment";
import type { Metadata } from "next";
import { cache } from "react";
import Link from "next/link";
import PortfolioViewImage from "@/components/PortfolioViewImage";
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
  return {
    title: text.title, description: text.description || text.category,
    alternates: { canonical },
    openGraph: { title: text.title, description: text.description || text.category, url: canonical, type: "website",
      images: project.coverVersion ? [{ url: coverPath(project), alt: text.title }] : [] },
    twitter: { card: "summary_large_image", title: text.title,
      images: project.coverVersion ? [coverPath(project)] : [] },
  };
}

export default async function ProjectPage({ params, searchParams }: Props) {
  const preview = (await searchParams).preview === "1";
  const [project, locale] = await Promise.all([getProject((await params).slug, preview), getLocale()]);
  if (!project) notFound();
  const strings = portfolioCopy[locale];
  const text = projectText(project, locale);
  const source = projectVideo(project);
  const site = isPreview() ? null : siteOrigin();
  const structured = !preview && site && source && project.coverVersion && project.publishedAt && {
    "@context": "https://schema.org", "@type": "VideoObject",
    name: text.title, description: text.description || text.category,
    thumbnailUrl: new URL(coverPath(project), site).href,
    uploadDate: project.publishedAt.toISOString(),
    ...(source.provider === "hosted" ? { embedUrl: new URL(`/portfolio/${project.slug}`,site).href } : { embedUrl: source.url }),
  };
  return (
    <article className="portfolio-shell py-10 sm:py-16">
      {structured && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />}
      <Link className="text-sm text-neutral-300 underline hover:text-orange-400" href="/portfolio">{strings.back}</Link>
      {preview && <p className="mt-5 w-fit rounded-sm border border-orange-500 px-3 py-1 text-sm text-orange-300">{strings.preview}</p>}
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.48fr)] lg:gap-14">
        <div className={`relative w-full overflow-hidden rounded-sm bg-neutral-900 ${project.orientation === "portrait" ? "mx-auto max-w-[22rem] aspect-[9/16]" : "aspect-video"}`}>
          <ProjectCover project={project} />
          <ProjectPlay project={project} locale={locale} />
        </div>
        <div className="min-w-0 space-y-4">
          <p className="text-sm font-medium text-orange-400">{text.category}{text.service && text.service !== text.category ? ` · ${text.service}` : ""}</p>
          <h1 className="portfolio-display break-words text-4xl sm:text-6xl">{text.title}</h1>
          {project.client && <p className="break-words text-neutral-300">{project.client}</p>}
          {text.description && <p className="whitespace-pre-line break-words leading-relaxed text-neutral-300">{text.description}</p>}
          <Link className="btn-primary" href="/sets">{strings.booking}</Link>
        </div>
      </div>
      {project.assets.some(a=>a.kind==="image")&&<section className="mt-12 grid gap-4 sm:grid-cols-2">{project.assets.filter(a=>a.kind==="image").map(a=><PortfolioViewImage key={a.id} src={mediaPath(a.id)} alt={text.title} loading="lazy" decoding="async" className="h-auto w-full rounded-sm object-contain"/>)}</section>}
    </article>
  );
}
