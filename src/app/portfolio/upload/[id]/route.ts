import {prisma} from "@/lib/prisma";
import {getCurrentUser} from "@/lib/session";
import {recordId} from "@/lib/booking-rules";
import {localPortfolioEnabled,localPortfolioReady,uploadLocalAsset} from "@/lib/local-portfolio";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
// Single rehearsal container: bound concurrent writes; no production activation.
const active=new Set<string>();
function validOrigin(r:Request){
 const origin=r.headers.get("origin");
 if(!origin||!["http://localhost:3080","http://127.0.0.1:3080","https://localhost:3080","https://127.0.0.1:3080"].includes(origin))return false;
 const site=r.headers.get("sec-fetch-site");
 return (!site||site==="same-origin")&&new URL(origin).host===r.headers.get("host");
}
export async function PUT(request:Request,{params}:{params:Promise<{id:string}>}){
 if(!localPortfolioEnabled()||!localPortfolioReady())return new Response(null,{status:404,headers});
 if(!validOrigin(request))return new Response(null,{status:403,headers});
 const id=recordId.safeParse((await params).id);if(!id.success)return new Response(null,{status:404,headers});
 const u=await getCurrentUser();if(!u||!(u.isOwner||u.canPortfolio))return new Response(null,{status:403,headers});
 const a=await prisma.portfolioAsset.findUnique({where:{id:id.data},select:{pathname:true,mime:true,expectedBytes:true,createdBy:true,uploadExpiresAt:true,readyAt:true,deletingAt:true,project:{select:{publishedAt:true}}}});
 if(!a||a.readyAt||a.deletingAt||a.project.publishedAt||(!u.isOwner&&a.createdBy!==u.id)||a.uploadExpiresAt.getTime()<=Date.now())return new Response(null,{status:404,headers});
 const length=request.headers.get("content-length");
 if(request.headers.get("content-type")!==a.mime||(length!==null&&length!==String(a.expectedBytes)))return new Response(null,{status:400,headers});
 if(active.has(id.data)||active.size>=2)return new Response(null,{status:429,headers});
 active.add(id.data);
 try{await uploadLocalAsset(a.pathname,a.mime,a.expectedBytes,a.uploadExpiresAt.getTime(),request.body);return new Response(null,{status:201,headers});}
 catch{return new Response(null,{status:400,headers});}
 finally{active.delete(id.data);}
}
