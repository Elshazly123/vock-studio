import {createHash} from "node:crypto";
import {prisma} from "./prisma";
import {boundedPublicCache} from "./public-cache";
import {DEFAULT_CAMPAIGN,decodeSeasonEnvelope,type SeasonalCampaign} from "./seasonal-campaign";

export const SEASON_SETTINGS_ID="seasonal-campaign-v1";
export const SEASON_SETTINGS_TAG="vock:seasonal-campaign:v1";
export const seasonRevision=(raw:string|null)=>createHash("sha256").update(raw===null?"missing":"row:"+raw).digest("hex");
// A dedicated settings row, analogous to hero-motion-v1; never touch id=main.
export async function readSeasonRecord(){
 const row=await prisma.siteSettings.findUnique({where:{id:SEASON_SETTINGS_ID},select:{heroImages:true}});
 const raw=row?.heroImages??null;
 const decoded=raw===null?null:decodeSeasonEnvelope(raw);
 // Invalid saved data is fail-closed, with recovery possible in the admin.
 const campaign=decoded?.campaign??(raw===null?DEFAULT_CAMPAIGN:{...DEFAULT_CAMPAIGN,enabled:false});
 return {raw,campaign,revision:seasonRevision(raw),updatedAt:decoded?.updatedAt??null,updatedBy:decoded?.updatedBy??null,invalid:raw!==null&&!decoded};
}
export const getSeasonCampaign=boundedPublicCache(async():Promise<SeasonalCampaign|null>=>{
 try{const row=await readSeasonRecord();return row.raw===null?null:row.campaign;}
 catch{return {...DEFAULT_CAMPAIGN,enabled:false};} // never break the homepage over a decoration
},SEASON_SETTINGS_TAG);
