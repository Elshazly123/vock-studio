"use client";

import { useRouter } from "next/navigation";
import PackagePicker, { type SelectedPackage } from "./PackagePicker";
import type { PricingCategoryData, DepositPolicyData } from "@/lib/types";
import type {ContactPackage} from "@/lib/contact-package-catalog";
import type { Locale } from "@/lib/i18n";

export default function BookFromSetPackages({
  setSlug,
  categories,
  depositPolicy,
  locale,
  contactPackages,
  whatsappNumber,
  setName,
  initialCategoryKey,
}: {
  setSlug: string;
  categories: PricingCategoryData[];
  depositPolicy: DepositPolicyData;
  locale: Locale;
  contactPackages?:ContactPackage[];
  whatsappNumber?:string;
  setName?:string;
  initialCategoryKey?:string;
}) {
  const router = useRouter();

  function handleSelect(pkg: SelectedPackage) {
    const params = new URLSearchParams({
      categoryId: pkg.categoryId,
      hours: String(pkg.hours),
    });
    router.push(`/book/${setSlug}?${params.toString()}`);
  }

  return <PackagePicker initialCategoryKey={initialCategoryKey} contactPackages={contactPackages} whatsappNumber={whatsappNumber} setName={setName} categories={categories} depositPolicy={depositPolicy} onSelect={handleSelect} locale={locale} />;
}
