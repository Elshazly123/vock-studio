import Link from "next/link";
import LanguageSwitcher from "./LanguageSwitcher";
import { t, type Locale } from "@/lib/i18n";

export default function Header({ locale }: { locale: Locale }) {
  const s = t(locale);
  return (
    <header className="border-b border-neutral-800">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-3 px-5 py-4">
        <Link href="/" className="flex items-baseline gap-2">
          <span className="font-black tracking-tighter text-2xl text-neutral-50">
            VOCK<span className="text-orange-500">©</span>
          </span>
          <span className="hidden font-mono text-[9px] uppercase tracking-[0.2em] text-neutral-500 sm:inline">
            Visual Output Creators Kingdom
          </span>
        </Link>
        <nav className="flex flex-wrap items-center gap-3">
          <Link href={locale==="ar"?"/services/studio-rental-cairo":"/en/services/studio-rental-cairo"} className="text-sm text-neutral-300 hover:text-orange-500">{locale==="ar"?"خدماتنا":"Services"}</Link>
          <Link href="/portfolio" className="text-sm text-neutral-300 hover:text-orange-500">
            {locale === "ar" ? "أعمالنا" : "Portfolio"}
          </Link>
          <Link href="/sets" className="text-sm text-neutral-300 hover:text-orange-500">
            {s.nav_sets}
          </Link>
          <Link href="/pricing" className="hidden text-sm text-neutral-300 hover:text-orange-500 sm:inline">
            {s.nav_pricing}
          </Link>
          <Link href="/sets" className="btn-primary">
            {s.nav_book}
          </Link>
          <LanguageSwitcher locale={locale} />
        </nav>
      </div>
    </header>
  );
}
