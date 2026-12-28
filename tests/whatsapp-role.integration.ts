// Exercise the actual built Next.js routes with synthetic CI-only accounts and an empty local database.
// No deployed site, real customer, production secret, or message provider is contacted.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {signAccess,hashPassword} from "../src/lib/auth";
import {cairoMonth} from "../src/lib/whatsapp-policy";

const dbUrl="postgresql://qa:qa@127.0.0.1:5432/vock_role_qa?schema=public";
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.GITHUB_REPOSITORY,"Elshazly123/vock-studio");
assert.equal(process.env.DATABASE_URL,dbUrl);
assert.equal(process.env.WHATSAPP_SEND_MODE,"off");
assert.ok(!process.env.VERCEL_ENV&&!process.env.VOCK_PRODUCTION_DATABASE_URL&&!process.env.WHATSAPP_ACCESS_TOKEN);
assert.match(process.env.SESSION_SECRET??"",/^[a-f0-9]{64}$/);
const origin="http://127.0.0.1:3080",db=new PrismaClient();
const month=cairoMonth();
const ledger="/admin/whatsapp?month="+month;
const exportPath="/admin/whatsapp/export?month="+month;
const owner="qa-wa-owner",staff="qa-wa-booking",quote="qa-wa-quote",denied="qa-wa-no-permission",locked="qa-wa-reset";
let passed=0;
function verified(label:string){console.log("PASS: "+label);passed++;}
function cookie(id?:string){return id?{"Cookie":"vock_session="+signAccess("admin",id,600,0)}:undefined;}
async function get(path:string,id?:string){return fetch(origin+path,{headers:cookie(id),redirect:"manual",signal:AbortSignal.timeout(30000)});}
async function visible(id:string,path=ledger){
 const r=await get(path,id);assert.equal(r.status,200);
 return (await r.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/<!--.*?-->/g,"");
}
async function forbidden(id:string|undefined,redirect:string){
 const r=await get(ledger,id);
 if(r.status===307||r.status===308)assert.equal(new URL(r.headers.get("location")??"",origin).pathname,redirect);
 else{assert.equal(r.status,200);const s=await r.text();assert.ok(s.includes("NEXT_REDIRECT")&&s.includes(redirect));assert.ok(!s.includes("<h1>مركز رسائل WhatsApp</h1>"));}
 assert.equal((await get(exportPath,id)).status,403);
}
async function main(){
 assert.equal(await db.teamMember.count(),0,"Must use empty synthetic database");
 assert.equal(await db.whatsAppMessage.count(),0);
 const passwordHash=await hashPassword(randomBytes(32).toString("hex"));
 await db.teamMember.createMany({data:[{id:owner,name:"Synthetic owner",username:owner,passwordHash,isOwner:true},{id:staff,name:"Synthetic booking staff",username:staff,passwordHash,canBookings:true},{id:quote,name:"Synthetic quote staff",username:quote,passwordHash,canBookings:false,canQuotations:true},{id:denied,name:"Synthetic unprivileged member",username:denied,passwordHash,canBookings:false},{id:locked,name:"Synthetic reset required",username:locked,passwordHash,canBookings:true,mustChangePassword:true}]});
 await db.whatsAppControl.create({data:{id:"main",paused:true,automatic:false,manual:false}});
 await db.whatsAppMessage.createMany({data:[{id:"qa-staff-ledger",dedupeKey:"qa-staff-ledger",actorId:staff,kind:"booking_confirmed",sourceId:"qa-staff-booking",recipient:"201000001111",templateName:"synthetic",status:"delivered",estimatedMicros:4000,month,consentSource:"synthetic"},{id:"qa-owner-ledger",dedupeKey:"qa-owner-ledger",actorId:owner,kind:"booking_confirmed",sourceId:"qa-owner-booking",recipient:"201000002222",templateName:"synthetic",status:"rejected",estimatedMicros:4000,month,consentSource:"synthetic"}]});
 const before=await db.whatsAppControl.findUniqueOrThrow({where:{id:"main"}});
 await forbidden(undefined,"/admin/login");verified("Anonymous denied page and CSV");
 await forbidden(denied,"/admin");verified("Unprivileged member denied page and CSV");
 await forbidden(locked,"/admin/account");verified("Password reset required blocks WhatsApp and CSV");
 const h=await visible(owner);
 for(const label of ["محاكاة تأكيد الحجز","القوالب وصحة الربط","التحكم في الإرسال","ميزانية الشهر","تقرير التكلفة","الإرسال متوقف","••••1111","••••2222"])assert.ok(h.includes(label),"Missing owner control or row: "+label);
 assert.ok(!h.includes("201000001111")&&!h.includes("201000002222"));verified("Owner sees both masked rows and management features");
 const csv=await get(exportPath,owner);assert.equal(csv.status,200);const csvText=await csv.text();assert.match(csvText,/month,kind,status,attempts,estimated_usd/);assert.ok(csvText.includes("booking_confirmed,delivered,1,0.004000")&&csvText.includes("booking_confirmed,rejected,1,0.004000"));assert.ok(!csvText.includes("1111")&&!csvText.includes("2222"));verified("Owner CSV is aggregate-only");
 const s=await visible(staff);
 assert.ok(s.includes("مركز رسائل WhatsApp")&&s.includes("••••1111")&&!s.includes("••••2222"));
 for(const label of ["محاكاة تأكيد الحجز","القوالب وصحة الربط","التحكم في الإرسال","ميزانية الشهر","تقرير التكلفة"])assert.ok(!new RegExp("<h2(?: [^>]*)?>"+label+"(?: · [^<]+)?</h2>").test(s),"Staff received owner-only section: "+label);
 for(const label of ["فحص اعتماد Meta","السماح بالإرسال","السقف التقديري الشهري بالدولار","حفظ الإعدادات","إيقاف فوري","معالجة الطلبات المعلقة"])assert.ok(!s.includes(label),"Staff received owner-only control: "+label);
 assert.equal((await get(exportPath,staff)).status,403);verified("Booking staff sees own rows only; owner management and CSV denied");
 const filtered=await visible(staff,ledger+"&last4=2222");assert.ok(filtered.includes("لا توجد محاولات إرسال بهذا الفلتر")&&!filtered.includes("••••2222"));verified("Filtering cannot expose another actor's records");
 const q=await visible(quote);assert.ok(q.includes("مركز رسائل WhatsApp")&&!q.includes("••••1111")&&!q.includes("••••2222")&&!q.includes("ميزانية الشهر"));assert.equal((await get(exportPath,quote)).status,403);verified("Quotation staff access is scoped and CSV denied");
 assert.deepEqual(await db.whatsAppControl.findUniqueOrThrow({where:{id:"main"}}),before);
 assert.equal(await db.whatsAppMessage.count(),2);assert.equal(await db.whatsAppJob.count(),0);verified("All route tests left sending paused and ledger unchanged");
 console.log("WhatsApp role acceptance: "+passed+"/9 checks passed.");
}
main().catch(e=>{console.error(e instanceof Error?e.message:"Role acceptance failed");process.exitCode=1;}).finally(()=>db.$disconnect());
