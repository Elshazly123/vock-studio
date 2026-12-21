"use client";
import {packageQuery} from "@/lib/package-choice";


import { useRouter } from "next/navigation";
import PackagePicker from "./PackagePicker";
import type { PricingCategoryData, DepositPolicyData } from "@/lib/types";
import type {ContactPackage} from "@/lib/contact-package-catalog";
import type { Locale } from "@/lib/i18n";

export default function PricingBrowser({ categories, locale, depositPolicy, contactPackages, whatsappNumber }: { categories: PricingCategoryData[]; locale: Locale; depositPolicy: DepositPolicyData; contactPackages?:ContactPackage[]; whatsappNumber?:string }) {
  const router = useRouter();
  return <PackagePicker categories={categories} depositPolicy={depositPolicy} onSelect={pkg => router.push("/sets"+packageQuery(pkg.categoryId,pkg.hours))} locale={locale} contactPackages={contactPackages} whatsappNumber={whatsappNumber} />;
}

