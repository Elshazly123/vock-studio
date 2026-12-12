import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,symlink,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mediaFile,mediaRange,writeMedia,verifyMedia,readMedia,deleteMedia} from './local-media.mjs';
const path='portfolio/project/asset.jpg',mime='image/jpeg',b=Buffer.from([255,216,255,224,5,6,7,8,9,255,217]),header=(m,x)=>m===mime&&x[0]===255&&x[1]===216&&x[2]===255;
const body=x=>new Response(x).body;
async function fixture(fn){const root=await mkdtemp(join(tmpdir(),'vock-local-'));try{await fn(root);}finally{await rm(root,{recursive:true,force:true});}}
const write=(root,x=b,bytes=b.length,expires=Date.now()+10000)=>writeMedia(root,path,mime,bytes,expires,body(x),header);
test('path is confined and traversal is rejected',()=>{assert.throws(()=>mediaFile('/tmp','portfolio/../x.jpg'));assert.throws(()=>mediaFile('/tmp','/etc/passwd'));assert.match(mediaFile('/tmp',path),/^\/tmp\/[a-f0-9]{64}$/);});
test('single range, suffix, open end and invalid ranges',()=>{assert.deepEqual(mediaRange('bytes=2-4',11),{start:2,end:4,partial:true});assert.deepEqual(mediaRange('bytes=-3',11),{start:8,end:10,partial:true});assert.deepEqual(mediaRange('bytes=8-',11),{start:8,end:10,partial:true});for(const x of ['bytes=0-1,4-5','bytes=11-','bytes=-0','bytes=4-2','bytes=9007199254740992-'])assert.equal(mediaRange(x,11),null);});
test('upload, verify and full read preserve bytes',()=>fixture(async r=>{await write(r);assert.equal(await verifyMedia(r,path,mime,b.length,header),true);const x=await readMedia(r,path,mime,null,{},b.length);assert.equal(x.status,200);assert.deepEqual(Buffer.from(await x.arrayBuffer()),b);}));
test('read partial and unsatisfiable ranges',()=>fixture(async r=>{await write(r);const x=await readMedia(r,path,mime,'bytes=2-4',{},b.length);assert.equal(x.status,206);assert.equal(x.headers.get('content-range'),'bytes 2-4/11');assert.deepEqual(Buffer.from(await x.arrayBuffer()),b.subarray(2,5));assert.equal((await readMedia(r,path,mime,'bytes=99-',{},b.length)).status,416);}));
test('immutable write refuses overwrite and cleans temp',()=>fixture(async r=>{await write(r);await assert.rejects(write(r));assert.equal((await readdir(r)).length,1);assert.equal(await verifyMedia(r,path,mime,b.length,header),true);}));
test('short, long, invalid header and expired upload leave no files',()=>fixture(async r=>{for(const args of [[b.subarray(0,4),b.length],[b,b.length-1],[Buffer.alloc(b.length),b.length],[b,b.length,Date.now()-1]])await assert.rejects(write(r,...args));assert.deepEqual(await readdir(r),[]);}));
test('symbolic links cannot be opened or overwritten',()=>fixture(async r=>{const external=join(r,'other');await writeFile(external,b);await symlink(external,mediaFile(r,path));assert.equal(await verifyMedia(r,path,mime,b.length,header),false);await assert.rejects(readMedia(r,path,mime,null,{},b.length));await assert.rejects(write(r));}));
test('mismatched expected size is refused',()=>fixture(async r=>{await write(r);assert.equal(await verifyMedia(r,path,mime,b.length+1,header),false);await assert.rejects(readMedia(r,path,mime,null,{},b.length+1));}));
test('deletion is scoped and idempotent',()=>fixture(async r=>{await write(r);await deleteMedia(r,path);await deleteMedia(r,path);assert.deepEqual(await readdir(r),[]);await assert.rejects(deleteMedia(r,'../bad'));}));
