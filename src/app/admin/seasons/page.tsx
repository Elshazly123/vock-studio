import {redirect} from "next/navigation";
import AdminShell from "@/components/AdminShell";
import SeasonalCampaignManager from "@/components/SeasonalCampaignManager";
import {getAccountSession} from "@/lib/session";
import {getLocale} from "@/lib/locale";
import {getPublicCatalog} from "@/lib/public-catalog";
import {getHomeSettings} from "@/lib/settings";
import {getHeroMotion} from "@/lib/hero-motion-store";
import {heroLabCatalogPhotos} from "@/lib/hero-lab";
import {DEFAULT_HERO_MOTION,selectHeroMedia} from "@/lib/hero-motion-settings";
import {publicCatalogUrl} from "@/lib/catalog-blob-policy";
import {canManageSeasons} from "@/lib/seasonal-campaign";
import {readSeasonRecord} from "@/lib/seasonal-campaign-store";
import "../../new-year-season.css";

export const metadata={robots:{index:false,follow:false},referrer:"no-referrer"} as const;
export const dynamic="force-dynamic";
export default async function SeasonsPage(){
 const session=await getAccountSession();
 if(!session)redirect("/admin/login");
 if(session.mustChangePassword)redirect("/admin/account");
 if(!canManageSeasons(session))redirect("/admin");
 const {sessionVersion,mustChangePassword,...user}=session;
 const [locale,record,sets,settings,savedMotion]=await Promise.all([getLocale(),readSeasonRecord(),getPublicCatalog(),getHomeSettings(),getHeroMotion()]);
 const config={...(savedMotion??DEFAULT_HERO_MOTION),mode:"depth" as const};
 const frames=settings.heroImages.length?settings.heroImages.slice(0,6):process.env.VERCEL_ENV==="preview"?Array.from({length:6},(_,i)=>"/images/hero/scene-"+(i+1)+".jpg"):sets.flatMap(s=>s.images).slice(0,6);
 const photos=selectHeroMedia(config,heroLabCatalogPhotos(sets),settings.heroImages.length?settings.heroImages:frames).map(src=>({src,unoptimized:publicCatalogUrl(src)||src.startsWith("data:")}));
 const {raw,...initial}=record;
 return <AdminShell user={user} locale={locale} active="seasons"><SeasonalCampaignManager locale={locale} initial={initial} photos={photos} config={config} now={Date.now()}/></AdminShell>;
}
