import {createHash} from "node:crypto";
import type {Prisma} from "@prisma/client";
import {prisma} from "./prisma";
import {boundedPublicCache} from "./public-cache";
import {decodeInstagramLinks,decodeInstagramCovers,instagramCards,INSTAGRAM_SHOWCASE_ID,INSTAGRAM_SHOWCASE_TAG,INSTAGRAM_LIMIT,MAX_COVER_BYTES,INITIAL_INSTAGRAM_COVERS,type InstagramCover} from "./instagram-showcase";

const hash=(raw:string)=>createHash("sha256").update(raw).digest("hex");
export function publicInstagramCover(cover:string){
 return cover.startsWith("data:")?"/instagram-cover/"+hash(cover):cover;
}
export async function readInstagramState(tx:Prisma.TransactionClient=prisma){
 const [main,media]=await Promise.all([
  tx.siteSettings.findUnique({where:{id:"main"},select:{instagramPosts:true}}),
  tx.siteSettings.findUnique({where:{id:INSTAGRAM_SHOWCASE_ID},select:{instagramPosts:true}})
 ]);
 const linksRaw=main?.instagramPosts??"[]",coversRaw=media?.instagramPosts??"[]";
 const links=decodeInstagramLinks(linksRaw),covers=media?decodeInstagramCovers(coversRaw):INITIAL_INSTAGRAM_COVERS.filter(c=>links.includes(c.url));
 return {mainExists:!!main,mediaExists:!!media,linksRaw,coversRaw,links,covers,
  revision:hash(JSON.stringify([!!main,linksRaw,!!media,coversRaw]))};
}
export function presentInstagramState(current:Awaited<ReturnType<typeof readInstagramState>>){
 return {revision:current.revision,posts:instagramCards(current.links,current.covers.map(c=>({...c,cover:publicInstagramCover(c.cover)})),INSTAGRAM_LIMIT)};
}
export const getInstagramCovers=boundedPublicCache(async()=>{
 const row=await prisma.siteSettings.findUnique({where:{id:INSTAGRAM_SHOWCASE_ID},select:{instagramPosts:true}});
 return (row?decodeInstagramCovers(row.instagramPosts):INITIAL_INSTAGRAM_COVERS).map(c=>({...c,cover:publicInstagramCover(c.cover)}));
},INSTAGRAM_SHOWCASE_TAG);
export async function readInlineInstagramCover(digest:string){
 if(!/^[a-f0-9]{64}$/.test(digest))return null;
 const current=await readInstagramState();
 const entry=current.covers.find(c=>current.links.includes(c.url)&&c.cover.startsWith("data:image/jpeg;base64,")&&hash(c.cover)===digest);
 if(!entry)return null;
 const bytes=Buffer.from(entry.cover.slice("data:image/jpeg;base64,".length),"base64");
 return bytes.length<=MAX_COVER_BYTES&&bytes[0]===255&&bytes[1]===216&&bytes.at(-2)===255&&bytes.at(-1)===217?bytes:null;
}
export async function persistInstagramState(tx:Prisma.TransactionClient,current:Awaited<ReturnType<typeof readInstagramState>>,links:string[],covers:InstagramCover[]){
 const linksRaw=JSON.stringify(links),coversRaw=JSON.stringify(covers.filter(c=>links.includes(c.url)));
 // Update main first so concurrent legacy and current editors cannot silently overwrite each other.
 if(current.mainExists){
  const r=await tx.siteSettings.updateMany({where:{id:"main",instagramPosts:current.linksRaw},data:{instagramPosts:linksRaw}});
  if(r.count!==1)throw Error("Instagram settings changed; reload.");
 }else await tx.siteSettings.create({data:{id:"main",instagramPosts:linksRaw},select:{id:true}});
 if(current.mediaExists){
  const r=await tx.siteSettings.updateMany({where:{id:INSTAGRAM_SHOWCASE_ID,instagramPosts:current.coversRaw},data:{instagramPosts:coversRaw}});
  if(r.count!==1)throw Error("Instagram covers changed; reload.");
 }else await tx.siteSettings.create({data:{id:INSTAGRAM_SHOWCASE_ID,instagramPosts:coversRaw},select:{id:true}});
 return presentInstagramState(await readInstagramState(tx));
}
