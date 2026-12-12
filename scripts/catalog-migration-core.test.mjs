import assert from "node:assert/strict";
import {test} from "node:test";
import {verifyCatalog,rollbackCatalog,changeCatalog,approvedOrigin} from "./catalog-migration-core.mjs";
const origin="https://testcatalog123.public.blob.vercel-storage.com";
const jpeg=Buffer.from([255,216,255,224,0,255,217]),inline="data:image/jpeg;base64,"+jpeg.toString("base64");
const row=(id,entries=[inline])=>({field:"Set.images",id,original:JSON.stringify(entries)});
const rows=[row("a",[inline,"/images/old.jpg",inline]),{field:"SiteSettings.heroImages",id:"main",original:JSON.stringify([inline])}];
const make=()=>{const map=new Map(),events=[];return {map,events,async decode(a){events.push("decode")},async read(a,u){events.push("read");return map.get(u)??null},async put(a,u){events.push("put");assert.ok(!map.has(u));map.set(u,{bytes:a.data,contentType:a.mime})}}};
test("origin restricts public catalog host, no userinfo, port or path",()=>{
 assert.equal(approvedOrigin(origin),origin);
 for(const bad of ["http:"+origin.slice(6),origin+"/",origin+":443",origin+".evil.test","https://private.blob.vercel-storage.com"])assert.throws(()=>approvedOrigin(bad));
});
test("verified transfer preserves duplicates, order and existing URLs",async()=>{
 const a=make();const p=await verifyCatalog(rows,1000,origin,a,{upload:true});
 assert.equal(p.assets,1);assert.equal(a.map.size,1);assert.equal(p.changes.length,2);assert.equal(p.changes[0].original,rows[0].original);
 const v=JSON.parse(p.changes[0].replacement);assert.equal(v[0],v[2]);assert.equal(v[1],"/images/old.jpg");assert.equal(a.events.filter(x=>x==="put").length,1);
});
test("verify only never uploads missing object",async()=>{const a=make();await assert.rejects(verifyCatalog(rows,1000,origin,a));assert.equal(a.map.size,0)});
test("all images decoded before upload; a bad decode blocks all writes",async()=>{
 const a=make();const b=Buffer.from(jpeg);b[4]=1;
 let n=0;a.decode=async()=>{if(++n===2)throw Error("invalid decode")};
 await assert.rejects(verifyCatalog([row("a"),row("b",["data:image/jpeg;base64,"+b.toString("base64")])],1000,origin,a,{upload:true}));
 assert.equal(a.map.size,0);
});
test("existing corrupt object stops and is not overwritten",async()=>{
 const a=make();await verifyCatalog(rows,1000,origin,a,{upload:true});const key=[...a.map.keys()][0];a.map.set(key,{bytes:Buffer.from([1]),contentType:"image/jpeg"});
 const before=a.events.filter(x=>x==="put").length;await assert.rejects(verifyCatalog(rows,1000,origin,a,{upload:true}));assert.equal(a.events.filter(x=>x==="put").length,before);
});
test("identical verified retry reuses existing object",async()=>{const a=make();await verifyCatalog(rows,1000,origin,a,{upload:true});await verifyCatalog(rows,1000,origin,a,{upload:true});assert.equal(a.events.filter(x=>x==="put").length,1)});
test("budget refusal before any remote operation",async()=>{const a=make();await assert.rejects(verifyCatalog(rows,1,origin,a,{upload:true}));assert.deepEqual(a.events,[])});
function fakeDb(originals){let state=new Map(originals.map(r=>[r.field+":"+r.id,r.original]));return {get state(){return state},transaction:async work=>{const copy=new Map(state);const result=await work(async(row,before,after)=>{const k=row.field+":"+row.id;if(copy.get(k)!==before)return 0;copy.set(k,after);return 1});state=copy;return result}}}
test("atomic compare and swap applies all rows then exact rollback",async()=>{const a=make(),p=await verifyCatalog(rows,1000,origin,a,{upload:true}),db=fakeDb(rows);
 assert.equal(await changeCatalog(p.changes,db.transaction),2);assert.equal(db.state.get("Set.images:a"),p.changes[0].replacement);
 assert.equal(await changeCatalog(rollbackCatalog(rows,1000,origin),db.transaction,{rollback:true}),2);assert.equal(db.state.get("Set.images:a"),rows[0].original);
});
test("stale row refuses entire transaction including earlier successful writes",async()=>{const a=make(),p=await verifyCatalog(rows,1000,origin,a,{upload:true}),db=fakeDb([rows[0],{...rows[1],original:"[]"}]);await assert.rejects(changeCatalog(p.changes,db.transaction));assert.equal(db.state.get("Set.images:a"),rows[0].original)});
test("rollback refuses later customer-facing edits",async()=>{const a=make(),p=await verifyCatalog(rows,1000,origin,a,{upload:true}),db=fakeDb(rows);await changeCatalog(p.changes,db.transaction);await db.transaction(cas=>cas(p.changes[0],p.changes[0].replacement,"[]"));await assert.rejects(changeCatalog(p.changes,db.transaction,{rollback:true}));assert.equal(db.state.get("Set.images:a"),"[]")});
test("non-catalog rows rejected before upload",async()=>{const a=make();await assert.rejects(verifyCatalog([{...rows[0],field:"Booking.paymentProofUrl"}],1000,origin,a,{upload:true}));assert.equal(a.map.size,0)});
