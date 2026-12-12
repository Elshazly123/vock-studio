export function mediaFile(root:string,pathname:string):string;
export function mediaRange(value:string|null,size:number):{start:number;end:number;partial:boolean}|null;
export function writeMedia(root:string,pathname:string,mime:string,bytes:number,expires:number,body:ReadableStream<Uint8Array>|null,checkHeader:(mime:string,bytes:Uint8Array)=>boolean):Promise<void>;
export function verifyMedia(root:string,pathname:string,mime:string,bytes:number,checkHeader:(mime:string,bytes:Uint8Array)=>boolean):Promise<boolean>;
export function readMedia(root:string,pathname:string,mime:string,range:string|null,headers:HeadersInit,expectedBytes:number):Promise<Response>;
export function deleteMedia(root:string,pathname:string):Promise<void>;
