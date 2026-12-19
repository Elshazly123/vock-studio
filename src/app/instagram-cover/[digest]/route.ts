import {readInlineInstagramCover} from "@/lib/instagram-showcase-store";
export const runtime="nodejs";
export async function GET(_request:Request,{params}:{params:Promise<{digest:string}>}){
 const {digest}=await params;
 const bytes=await readInlineInstagramCover(digest);
 if(!bytes)return new Response(null,{status:404,headers:{"Cache-Control":"no-store"}});
 return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"image/jpeg","Content-Length":String(bytes.length),"X-Content-Type-Options":"nosniff","Cache-Control":"public, max-age=31536000, immutable"}});
}
