import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { currentCancellationHours } from "@/lib/cancellation-policy";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { parseCategory } from "@/lib/types";
import {publicSessionCategories,resolvePublicPackage} from "@/lib/public-package-catalog";
import Link from "next/link";
import { bookingSetSelect, bookingSetName } from "@/lib/read-projections";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import BookingWizard from "@/components/BookingWizard";

export default async function BookPage({
  params,
  searchParams,
}: {
  params: Promise<{ setSlug: string }>;
  searchParams: Promise<{ categoryId?: string|string[]; hours?: string|string[] }>;
}) {
  const raw = await prisma.set.findUnique({ where: { slug: (await params).setSlug }, select: bookingSetSelect });
  if (!raw?.isActive) notFound();
  const locale = await getLocale();
  const s = t(locale);
  const setName = bookingSetName(raw, locale);

  const rawCategories = await prisma.pricingCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { tiers: { orderBy: { hours: "asc" } } },
  });
  const categories = publicSessionCategories(rawCategories.map(parseCategory));

  const query = await searchParams;
  const selection=resolvePublicPackage(categories,query.categoryId,query.hours);
  const preselected=selection?{categoryId:selection.category.id,hours:selection.tier.hours}:undefined;
  const setSlug=(await params).setSlug;

  return (
    <section className="mx-auto max-w-xl px-5 py-12">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.book_session}</p>
      <h1 className="mb-8 font-black tracking-tight text-2xl text-neutral-50">{setName}</h1>
      <Link href={"/sets/"+setSlug+(selection?.query??"")} className="mb-5 inline-flex min-h-11 items-center text-sm text-neutral-300 underline">{locale==="ar"?"العودة لصور وتفاصيل السيت":"Back to set photos & details"}</Link>
      {(query.categoryId!==undefined||query.hours!==undefined)&&!selection&&<p role="status" className="mb-4 text-sm text-orange-200">{locale==="ar"?"الباقة المختارة لم تعد متاحة. اختار باقة حالية.":"The selected package is no longer available. Choose a current package."}</p>}
      <BookingWizard setId={raw.id} setName={setName} categories={categories} depositPolicy={await getDepositPolicy()} cancellationHours={await currentCancellationHours(prisma)} preselected={preselected} locale={locale} />
    </section>
  );
}
