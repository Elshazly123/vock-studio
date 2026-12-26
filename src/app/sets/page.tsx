import {resolvePublicPackage,sessionDuration} from "@/lib/public-package-catalog";
import {prisma} from "@/lib/prisma";
import {parseCategory,localizeCategory,formatEGP} from "@/lib/types";
import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import { getPublicCatalog } from "@/lib/public-catalog";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import HomeSetGallery from "@/components/HomeSetGallery";
import {publicMetadata} from "@/lib/seo";

export const revalidate = 30;

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/sets",locale==="ar"?"سيتات ولوكيشنات تصوير للإيجار في القاهرة":"Photography studio sets for rent in Cairo",locale==="ar"?"شاهد صور سيتات VOCK Studio بمدينة نصر واختر لوكيشن التصوير والباقات والمواعيد المتاحة.":"Browse VOCK Studio sets in Nasr City, choose a shooting location and check packages and availability.",locale);
}

export default async function SetsPage({searchParams}:{searchParams:Promise<{categoryId?:string|string[],hours?:string|string[]}>}) {
  const q=await searchParams;
  const hasChoice=q.categoryId!==undefined||q.hours!==undefined;
  const [sets,locale,rows]=await Promise.all([getPublicCatalog(),getLocale(),hasChoice?prisma.pricingCategory.findMany({where:{isActive:true},include:{tiers:true}}):[]]);
  const selection=resolvePublicPackage(rows.map(parseCategory),q.categoryId,q.hours);
  const choice=selection?.query;
  const s = t(locale);

  return (
    <section className="vock-home-shell py-12 sm:py-16">
      <h1 className="vock-page-title font-black text-neutral-50">{sets.length} {s.sets_title_suffix}</h1>
      <p className="mt-3 max-w-xl text-base text-neutral-300">{s.sets_sub}</p>
      <div className="mt-8">
        {selection&&<div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-orange-800/60 bg-neutral-900 p-4"><div><p className="text-xs text-neutral-400">{locale==="ar"?"باقتك المختارة":"Selected package"}</p><p className="mt-1 font-semibold text-orange-300">{localizeCategory(selection.category,locale).label} · {sessionDuration(selection.tier.hours,locale)} · {formatEGP(selection.tier.price,locale)}</p><p className="mt-1 text-sm text-neutral-300">{locale==="ar"?"شاهد صور السيت أو انتقل للمواعيد مباشرة.":"Browse set photos or go straight to available times."}</p></div><Link href={localizedPublicPath("/pricing?service="+encodeURIComponent(selection.category.key),locale)} className="btn-secondary">{locale==="ar"?"تغيير الباقة":"Change package"}</Link></div>}
        {hasChoice&&!selection&&<p role="status" className="mb-5 rounded-lg border border-neutral-700 p-4 text-sm text-neutral-200">{locale==="ar"?"الباقة المختارة لم تعد متاحة. اختار باقة حالية من الأسعار أو استكشف السيتات.":"That package is no longer available. Choose a current package or browse the sets."} <Link className="text-orange-300 underline" href={localizedPublicPath("/pricing",locale)}>{locale==="ar"?"الأسعار الحالية":"Current pricing"}</Link></p>}
        {!sets.length&&<p className="rounded-lg border border-neutral-800 p-5 text-neutral-300">{locale==="ar"?"السيتات غير متاحة للعرض دلوقتي. تواصل مع الاستوديو للتفاصيل.":"No studio sets are currently listed. Contact the studio for details."} <Link href={localizedPublicPath("/pricing#custom",locale)} className="text-orange-300 underline">{locale==="ar"?"اطلب عرض سعر":"Request a quote"}</Link></p>}
        <HomeSetGallery choice={choice} sets={sets} locale={locale} all />
      </div>
    </section>
  );
}
