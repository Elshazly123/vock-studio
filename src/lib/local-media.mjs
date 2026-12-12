import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { open, link, unlink, statfs } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const types = { 'video/mp4':'mp4', 'video/webm':'webm', 'image/jpeg':'jpg', 'image/png':'png', 'image/webp':'webp' };
export function mediaFile(root, pathname) {
  if (!/^portfolio\/[A-Za-z0-9_-]{1,80}\/[A-Za-z0-9_-]{1,80}\.(mp4|webm|jpg|png|webp)$/.test(pathname)) throw Error('Invalid media path');
  return join(root, createHash('sha256').update(pathname).digest('hex'));
}
export function mediaRange(value, size) {
  if (!value) return { start:0, end:size-1, partial:false };
  const m = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!m || (!m[1] && !m[2]) || size < 1) return null;
  const a=m[1]?Number(m[1]):null, b=m[2]?Number(m[2]):null;
  if ([a,b].some(n=>n!==null&&!Number.isSafeInteger(n))) return null;
  const start=a===null?Math.max(0,size-b):a, end=a===null?size-1:Math.min(size-1,b??size-1);
  return start>=size||start>end?null:{start,end,partial:true};
}
export async function writeMedia(root, pathname, mime, bytes, expires, body, checkHeader) {
  const target=mediaFile(root,pathname);
  if (!Object.hasOwn(types,mime)||!pathname.endsWith('.'+types[mime])||!Number.isSafeInteger(bytes)||bytes<1||bytes>(mime.startsWith('video/')?104857600:10485760)||Date.now()>=expires||!body) throw Error('Invalid upload');
  const disk=await statfs(root);if(disk.bavail*disk.bsize < bytes+1073741824)throw Error('Insufficient disk reserve');
  const tmp=join(root,'.upload-'+randomUUID());
  let handle, count=0, prefix=Buffer.alloc(0);
  try {
    handle=await open(tmp,'wx',0o600);
    await pipeline(Readable.fromWeb(body),new Transform({transform(chunk,_enc,cb){count+=chunk.length;if(count>bytes||Date.now()>=expires)return cb(Error('Upload limit'));if(prefix.length<32)prefix=Buffer.concat([prefix,chunk.subarray(0,32-prefix.length)]);cb(null,chunk);}}),new Writable({write(chunk,_enc,cb){handle.writeFile(chunk).then(()=>cb(),cb);}}),{signal:AbortSignal.timeout(Math.max(1,Math.min(1800000,expires-Date.now())))});
    if(count!==bytes||!checkHeader(mime,prefix)||Date.now()>=expires)throw Error('Incomplete or invalid upload');
    await handle.sync();await handle.close();handle=undefined;
    // link is atomic and cannot overwrite an existing immutable asset.
    await link(tmp,target);
  } finally {if(handle)await handle.close().catch(()=>{});await unlink(tmp).catch(()=>{});}
}
export async function verifyMedia(root, pathname, mime, bytes, checkHeader) {
  let h;try {h=await open(mediaFile(root,pathname),constants.O_RDONLY|constants.O_NOFOLLOW);const s=await h.stat();if(!s.isFile()||s.size!==bytes)return false;const b=Buffer.alloc(Math.min(32,s.size));const r=await h.read(b,0,b.length,0);return checkHeader(mime,b.subarray(0,r.bytesRead));}catch{return false;}finally{await h?.close();}
}
export async function readMedia(root, pathname, mime, range, headers, expectedBytes) {
  if(!Object.hasOwn(types,mime)||!pathname.endsWith('.'+types[mime]))throw Error('Invalid media type');
  const h=await open(mediaFile(root,pathname),constants.O_RDONLY|constants.O_NOFOLLOW);
  try {
    const s=await h.stat();if(!s.isFile()||s.size<1||s.size!==expectedBytes)throw Error('Invalid media');
    const r=mediaRange(range,s.size);const out=new Headers(headers);out.set('Accept-Ranges','bytes');out.set('Content-Type',mime);out.set('Content-Disposition','inline');
    if(!r){await h.close();out.set('Content-Range','bytes */'+s.size);return new Response(null,{status:416,headers:out});}
    out.set('Content-Length',String(r.end-r.start+1));if(r.partial)out.set('Content-Range',`bytes ${r.start}-${r.end}/${s.size}`);
    return new Response(Readable.toWeb(h.createReadStream({start:r.start,end:r.end,autoClose:true})),{status:r.partial?206:200,headers:out});
  }catch(e){await h.close();throw e;}
}
export async function deleteMedia(root, pathname){try{await unlink(mediaFile(root,pathname));}catch(e){if(e.code!=='ENOENT')throw e;}}
