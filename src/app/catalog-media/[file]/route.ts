import {catalogImage} from "@/lib/local-catalog";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{file:string}>}){
 const match=/^([a-f0-9]{64})\.jpg$/.exec((await params).file);
 if(!match)return new Response(null,{status:404});
 return catalogImage(match[1]);
}
