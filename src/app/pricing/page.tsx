import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { parseCategory } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import PricingBrowser from "@/components/PricingBrowser";
import {publicMetadata} from "@/lib/seo";

export const revalidate = 30;

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/pricing",locale==="ar"?"أسعار حجز استوديو التصوير والبودكاست في القاهرة":"Studio rental, podcast & shooting packages in Cairo",locale==="ar"?"قارن باقات وأسعار VOCK Studio الحالية للتصوير وتأجير السيتات، واعرف قيمة العربون قبل الحجز.":"Compare current VOCK Studio packages for shooting and studio rental, and review deposits before booking.",locale);
}

export default async function PricingPage() {
  const raw = await prisma.pricingCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { tiers: { orderBy: { hours: "asc" } } },
  });
  const categories = raw.map(parseCategory);
  const locale = await getLocale();
  const s = t(locale);

  return (
    <section className="mx-auto max-w-5xl px-5 py-14">
      <p className="mb-2 font-mono text-[11px] uppercase tracking-widest text-orange-500">{s.nav_pricing}</p>
      <h1 className="font-black tracking-tight text-3xl text-neutral-50">{s.pricing_page_title}</h1>
      <p className="mt-2 max-w-xl text-sm text-neutral-400">{s.pricing_page_sub}</p>

      <div className="mt-8">
        <div id="prices" className="scroll-mt-24"><PricingBrowser categories={categories} depositPolicy={await getDepositPolicy()} locale={locale} /></div>
      </div>

      <div className="mt-10 text-center">
        <Link href="/sets" className="btn-primary inline-flex">
          {s.pricing_cta}
        </Link>
      </div>
    </section>
  );
}
