"use server";
import {recordIncident,recordIncidentCode} from "./incidents";
import {randomUUID} from "node:crypto";
import {getCurrentUser} from "./session";
import {prisma} from "./prisma";
import {serializable,recordId} from "./booking-rules";
import {uploadInput,assetPath,type MediaMime} from "./portfolio-upload-rules";
import {storageReady,makeUploadUrl,verifyAsset,removeAssetFile} from "./portfolio-blob";
async function actor(){const u=await getCurrentUser();if(!u||!(u.isOwner||u.canPortfolio))throw Error("Forbidden");return u;}
export async function portfolioStorageStatus(){await actor();return storageReady();}
export async function preparePortfolioUpload(input:unknown){
 const u=await actor();const p=uploadInput.safeParse(input);if(!p.success)return {error:"Invalid format or file size."};if(!storageReady()){await recordIncidentCode("portfolio.upload","storage_config");return {error:"Portfolio storage is not connected to this environment."};}
 const {projectId,mime,bytes}=p.data,id=randomUUID(),pathname=assetPath(projectId,id,mime),uploadExpiresAt=new Date(Date.now()+30*60000);
 const r=await serializable(async tx=>{
  const project=await tx.portfolioProject.findUnique({where:{id:projectId},select:{publishedAt:true}});
  if(!project||project.publishedAt)return {error:"Unpublish the project before changing its media."};
  // Count pending uploads too, so retrying cannot mint unlimited upload URLs.
  const assets=await tx.portfolioAsset.findMany({where:{projectId},select:{kind:true}});
  if(assets.length>=12||mime.startsWith("video/")&&assets.filter(a=>a.kind==="video").length>=1)return {error:"Maximum one video and twelve assets per project."};
  await tx.portfolioAsset.create({data:{id,projectId,pathname,kind:mime.startsWith("video/")?"video":"image",mime,expectedBytes:bytes,createdBy:u.id,uploadExpiresAt}});
  return {ok:true};
 });
 if("error" in r)return r;
 try{return {id,url:await makeUploadUrl(pathname,mime,bytes,uploadExpiresAt.getTime())};}
 catch(error){await recordIncident("portfolio.upload",error);return {error:"Unable to authorize upload. Remove the pending item after its upload window expires."};}
}
export async function finishPortfolioUpload(id:string){
 const u=await actor();if(!recordId.safeParse(id).success)return {error:"Invalid media."};
 const a=await prisma.portfolioAsset.findUnique({where:{id},include:{project:{select:{publishedAt:true}}}});
 if(!a||a.deletingAt||a.project.publishedAt||(!u.isOwner&&a.createdBy!==u.id))return {error:"Media not available."};if(a.readyAt)return {ok:true};
 try{
  if(!await verifyAsset(a.pathname,a.mime as MediaMime,a.expectedBytes))return {error:"Uploaded file is incomplete or its format is invalid."};
  return await serializable(async tx=>{
   const row=await tx.portfolioAsset.findUnique({where:{id},include:{project:{select:{publishedAt:true}}}});
   if(!row||row.deletingAt||row.project.publishedAt)return {error:"Unpublish the project first."};
   await tx.portfolioAsset.update({where:{id},data:{readyAt:new Date()}});return {ok:true};
  });
 }catch(e){await recordIncident("portfolio.verify",e);return {error:"Unable to verify the uploaded file. Try finishing again."};}
}
export async function removePortfolioAsset(id:string){
 const u=await actor();if(!recordId.safeParse(id).success)return {error:"Invalid media."};
 const a=await prisma.portfolioAsset.findUnique({where:{id},include:{project:{select:{publishedAt:true}}}});
 if(!a)return {ok:true};if(a.project.publishedAt||(!u.isOwner&&a.createdBy!==u.id))return {error:"Unpublish the project first."};
 // Don't delete while the signed write URL is still valid (it could recreate the object).
 if(a.uploadExpiresAt.getTime()>Date.now())return {error:"The upload window is still active. Remove this item when it expires."};
 try{
  // Hide the asset before deleting external storage; a failed deletion remains a pending item for retry.
  const hidden=await serializable(async tx=>{
   const row=await tx.portfolioAsset.findUnique({where:{id},include:{project:{select:{publishedAt:true}}}});
   if(!row||row.project.publishedAt)return false;
   await tx.portfolioAsset.update({where:{id},data:{readyAt:null,deletingAt:new Date()}});return true;
  });
  if(!hidden)return {error:"Project changed. Refresh first."};
  await removeAssetFile(a.pathname);await prisma.portfolioAsset.deleteMany({where:{id,readyAt:null,deletingAt:{not:null}}});return {ok:true};
 }catch(error){await recordIncident("portfolio.remove",error);return {error:"Unable to remove the file. Retry from the media list."};}
}
