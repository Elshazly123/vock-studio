import {recordId} from "@/lib/booking-rules";
import {canManagePortfolio} from "@/lib/portfolio";
import {makeReadUrl} from "@/lib/portfolio-blob";
import {prisma} from "@/lib/prisma";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const id=recordId.safeParse((await params).id);if(!id.success)return new Response(null,{status:404,headers});
 const a=await prisma.portfolioAsset.findUnique({where:{id:id.data},select:{pathname:true,readyAt:true,project:{select:{publishedAt:true}}}});
 if(!a?.readyAt||(!a.project.publishedAt&&!await canManagePortfolio()))return new Response(null,{status:404,headers});
 try{const url=await makeReadUrl(a.pathname,a.project.publishedAt?30:5);return new Response(null,{status:307,headers:{...headers,Location:url}});}catch{return new Response(null,{status:503,headers});}
}
