"use server";
import {revalidatePath,revalidateTag} from "next/cache";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {canManageSeasons,parseSeasonCampaign,type SeasonEnvelope} from "./seasonal-campaign";
import {readSeasonRecord,seasonRevision,SEASON_SETTINGS_ID,SEASON_SETTINGS_TAG} from "./seasonal-campaign-store";

export async function publishSeasonCampaign(input:unknown,expected:unknown){
 const user=await getCurrentUser();
 if(!canManageSeasons(user)||!user)return {ok:false as const,error:"permission" as const};
 const campaign=parseSeasonCampaign(input);
 if(!campaign||typeof expected!=="string"||!(/^[a-f0-9]{64}$/).test(expected))return {ok:false as const,error:"invalid" as const};
 const current=await readSeasonRecord();
 if(current.revision!==expected)return {ok:false as const,error:"conflict" as const};
 const entry:SeasonEnvelope={campaign,updatedAt:new Date().toISOString(),updatedBy:user.name.replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,120)||user.id};
 const data=JSON.stringify(entry);
 if(current.raw===null){
  try{await prisma.siteSettings.create({data:{id:SEASON_SETTINGS_ID,heroImages:data},select:{id:true}})}
  catch(error){if((error as {code?:string})?.code==="P2002")return {ok:false as const,error:"conflict" as const};throw error;}
 }else{
  const result=await prisma.siteSettings.updateMany({where:{id:SEASON_SETTINGS_ID,heroImages:current.raw},data:{heroImages:data}});
  if(result.count!==1)return {ok:false as const,error:"conflict" as const};
 }
 revalidateTag(SEASON_SETTINGS_TAG);
 revalidatePath("/");
 revalidatePath("/admin/seasons");
 return {ok:true as const,campaign,revision:seasonRevision(data),updatedAt:entry.updatedAt,updatedBy:entry.updatedBy};
}
