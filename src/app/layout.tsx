import {siteOrigin} from "@/lib/deployment";
import {publicIndexing,OFFICIAL_ORIGIN} from "@/lib/seo";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { isAdminHost } from "@/lib/admin-host";
import MobileBooking from "@/components/MobileBooking";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import Link from "next/link";
import { IBM_Plex_Sans_Arabic, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import PublicPageTransition from "@/components/PublicPageTransition";
import ConversionTracker from "@/components/ConversionTracker";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import AssistantLink from "@/components/AssistantLink";
import {getPublicAssistantVisible} from "@/lib/ai-foundation-store";
import StructuredData from "@/components/StructuredData";
import { getContactSettings } from "@/lib/settings";
import { getLocale } from "@/lib/locale";
import { t } from "@/lib/i18n";

const body = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
});

const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-mono",
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const isAr = locale === "ar";

  const origin = siteOrigin();
  return {
    metadataBase: new URL(publicIndexing()?OFFICIAL_ORIGIN:origin??OFFICIAL_ORIGIN),
    robots: {index:publicIndexing(),follow:publicIndexing()},
    title: {
      default: isAr ? "استوديو تصوير في مدينة نصر، القاهرة | VOCK Studio" : "Photography & video studio in Nasr City, Cairo | VOCK Studio",
      template: "%s | VOCK Studio",
    },
    description: isAr
      ? "استوديو VOCK في مدينة نصر — سيتات تصوير جاهزة (بودكاست، ريلز، فوتوغرافي)، احجز باقتك أونلاين بديبوزيت بسيط."
      : "VOCK Studio in Nasr City — ready-made shooting sets (podcast, reels, photography). Book your package online with a simple deposit.",
    openGraph: {
      title: isAr ? "VOCK | استوديو تصوير في مدينة نصر" : "VOCK | Photography Studio in Nasr City",
      description: isAr ? "سيتات تصوير جاهزة — بودكاست، ريلز، فوتوغرافي." : "Ready-made shooting sets — podcast, reels, photography.",
      locale: isAr ? "ar_EG" : "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: "VOCK",
      description: isAr ? "احجز أونلاين في دقايق." : "Book online in minutes.",
    },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [settings,locale,assistantVisible]=await Promise.all([getContactSettings(),getLocale(),getPublicAssistantVisible()]);
  const strings = t(locale);
  const admin = process.env.VERCEL_ENV==="production" && isAdminHost((await headers()).get("host"));

  return (
    <html lang={locale} dir={strings.dir} className={`${body.variable} ${mono.variable}`}>
      <body className="bg-ink font-body text-neutral-100 antialiased">
        {!admin&&<><StructuredData /><WhatsAppButton whatsappNumber={settings.whatsappNumber} />{assistantVisible&&<AssistantLink ar={locale==="ar"}/>}<ConversionTracker locale={locale}/><MobileBooking ar={locale==="ar"}/></>}
        <div className="flex min-h-screen flex-col">
          {admin?<header className="border-b border-neutral-800"><div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-3"><Link href="/admin" className="font-black text-lg">VOCK <span className="text-xs font-medium text-orange-400">{locale==="ar"?"الإدارة":"Management"}</span></Link><LanguageSwitcher locale={locale}/></div></header>:<Header locale={locale} />}
          <main className="flex-1 min-w-0">{children}</main>
          {!admin&&<PublicPageTransition/>}
          {!admin&&<Footer settings={settings} locale={locale} />}
        </div>
      </body>
    </html>
  );
}
