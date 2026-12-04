import {z} from "zod";
export const MIME_EXT={"video/mp4":"mp4","video/webm":"webm","image/jpeg":"jpg","image/png":"png","image/webp":"webp"} as const;
export const MIME_TYPES=["video/mp4","video/webm","image/jpeg","image/png","image/webp"] as const;
export type MediaMime=typeof MIME_TYPES[number];
export const maxBytes=(mime:MediaMime)=>mime.startsWith("video/")?100*1024*1024:10*1024*1024;
export const uploadInput=z.object({projectId:z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),mime:z.enum(MIME_TYPES),bytes:z.number().int().positive()}).strict().refine(v=>v.bytes<=maxBytes(v.mime));
export function assetPath(projectId:string,id:string,mime:MediaMime){return "portfolio/"+projectId+"/"+id+"."+MIME_EXT[mime];}
export function matchesMediaHeader(mime:MediaMime,bytes:Uint8Array){
 const str=(start:number,end:number)=>String.fromCharCode(...bytes.slice(start,end));
 if(mime==="video/mp4")return bytes.length>=12&&str(4,8)==="ftyp";
 if(mime==="video/webm")return bytes.length>=4&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;
 if(mime==="image/jpeg")return bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(mime==="image/png")return bytes.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>v===bytes[i]);
 return bytes.length>=12&&str(0,4)==="RIFF"&&str(8,12)==="WEBP";
}
