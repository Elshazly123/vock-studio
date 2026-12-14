import {recordId} from "@/lib/booking-rules";
import {allowPortfolioView} from "@/lib/portfolio-view-policy";
import {canManagePortfolio} from "@/lib/portfolio";
import {makeReadUrl} from "@/lib/portfolio-blob";
import {prisma} from "@/lib/prisma";
import {localPortfolioEnabled,readLocalAsset} from "@/lib/local-portfolio";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const id=recordId.safeParse((await params).id);if(!id.success)return new Response(null,{status:404,headers});
 const a=await prisma.portfolioAsset.findUnique({where:{id:id.data},select:{pathname:true,kind:true,mime:true,expectedBytes:true,readyAt:true,deletingAt:true,project:{select:{publishedAt:true}}}});
 if(!a?.readyAt||a.deletingAt||(!a.project.publishedAt&&!await canManagePortfolio()))return new Response(null,{status:404,headers});
 if(!allowPortfolioView(request.headers,a.kind==="video"?"video":"image"))return new Response(null,{status:403,headers});
 try{if(localPortfolioEnabled())return await readLocalAsset(a.pathname,a.mime,a.expectedBytes,request,headers);const url=await makeReadUrl(a.pathname,a.kind==="video"?10:5);return new Response(null,{status:307,headers:{...headers,Location:url}});}catch{return new Response(null,{status:503,headers});}
}
