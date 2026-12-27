import {MAX_INPUT_BYTES,sameOrigin} from "./ai-assistant-policy";
export function assistantJson(data:unknown,status=200){return Response.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"}})}
export async function readAssistantInput(request:Request,maxBytes=MAX_INPUT_BYTES):Promise<unknown>{
 const url=new URL(request.url);
 if(!sameOrigin(request.headers.get("origin"),request.headers.get("host"),url.protocol))throw Error("origin");
 if(request.headers.get("sec-fetch-site")==="cross-site")throw Error("origin");
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("content-type")??""))throw Error("type");
 const n=request.headers.get("content-length");
 if(n!==null&&(!/^\d+$/.test(n)||Number(n)>maxBytes))throw Error("size");
 const reader=request.body?.getReader();if(!reader)throw Error("body");
 let size=0;const parts:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw Error("size")}parts.push(value)}}finally{reader.releaseLock()}
 const body=new Uint8Array(size);let pos=0;for(const p of parts){body.set(p,pos);pos+=p.length}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(body));
}
