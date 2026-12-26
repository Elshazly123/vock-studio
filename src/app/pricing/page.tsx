import Brief from "@/components/Brief";
import {getContactSettings} from "@/lib/settings";
import {publicSessionCategories,selectedPublicService} from "@/lib/public-package-catalog";
import Link from "next/link";
import {localizedPublicPath} from "@/lib/public-language";
import { prisma } from "@/lib/prisma";
import { getDepositPolicy } from "@/lib/deposit-policy";
import { parseCategory } from "@/lib/types";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";
import PricingBrowser from "@/components/PricingBrowser";
import {publicMetadata} from "@/lib/seo";
import {readContactPackages} from "@/lib/contact-package-catalog";

export const revalidate = 30;

export async function generateMetadata() {
  const locale = await getLocale();
  return publicMetadata("/pricing",locale==="ar"?"أسعار حجز استوديو التصوير والبودكاست في القاهرة":"Studio rental, podcast & shooting packages in Cairo",locale==="ar"?"قارن باقات وأسعار VOCK Studio الحالية للتصوير وتأجير السيتات، واعرف قيمة العربون قبل الحجز.":"Compare current VOCK Studio packages for shooting and studio rental, and review deposits before booking.",locale);
}

export default async function PricingPage({searchParams}:{searchParams:Promise<{service?:string|string[]}>}) {
  const raw = await prisma.pricingCategory.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: { tiers: { orderBy: { hours: "asc" } } },
  });
  const categories = raw.map(parseCategory);
  const locale = await getLocale();
  const contact=await getContactSettings(),ar=locale==="ar";
  const contactPackages=(await readContactPackages(prisma)).filter(p=>categories.some(c=>c.key===p.serviceKey));
  const s = t(locale);
  const query=await searchParams;
  const active=selectedPublicService(categories,query.service);

  return (
    <section className="vock-home-shell py-12 sm:py-16">
      <h1 className="vock-page-title font-black text-neutral-50">{s.pricing_page_title}</h1>
      <p className="mt-3 max-w-xl text-base text-neutral-300">{s.pricing_page_sub}</p>
      <a data-vock-event="quote" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-orange-300 underline" href="#custom">{ar?"عايز باقة مخصصة؟ اطلب عرض سعر":"Need a custom package? Request a quote"}</a>

      <div className="mt-8">
        <div id="prices" className="scroll-mt-24"><PricingBrowser initialCategoryKey={active} categories={publicSessionCategories(categories)} depositPolicy={await getDepositPolicy()} locale={locale} contactPackages={contactPackages} whatsappNumber={contact.whatsappNumber} /></div>
      </div>

      <Brief key={typeof query.service==="string"?query.service:"default"} initialService={typeof query.service==="string"?query.service:undefined} ar={ar} number={contact.whatsappNumber}/>
      <div className="mt-10 text-center">
        <Link href={localizedPublicPath("/sets",locale)} className="btn-primary inline-flex">
          {s.pricing_cta}
        </Link>
      </div>
    </section>
  );
}

