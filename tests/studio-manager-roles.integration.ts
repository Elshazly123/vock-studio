// Disposable CI-only database. No external messages, model calls or real customers.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {formatInTimeZone} from "date-fns-tz";
import {hashPassword,signAccess} from "../src/lib/auth";
import {managerTopics} from "../src/lib/ai-assistant-policy";
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.GITHUB_REPOSITORY,"Elshazly123/vock-studio");
assert.equal(process.env.DATABASE_URL,"postgresql://qa:qa@127.0.0.1:5432/vock_role_qa?schema=public");
assert.equal(process.env.WHATSAPP_SEND_MODE,"off");
assert.ok(!process.env.VERCEL_ENV&&!process.env.VERCEL_OIDC_TOKEN&&!process.env.AI_GATEWAY_API_KEY&&!process.env.VOCK_PRODUCTION_DATABASE_URL);
assert.match(process.env.SESSION_SECRET??"",/^[a-f0-9]{64}$/);
const db=new PrismaClient(),origin="http://127.0.0.1:3080",owner="qa-ai-owner",manager="qa-ai-manager",quoting="qa-ai-quoting",staff="qa-ai-staff",locked="qa-ai-locked";
const day=formatInTimeZone(new Date(),"Africa/Cairo","yyyy-MM-dd"),today=new Date(day+"T00:00:00.000Z"),past=new Date(today.getTime()-10*86400000);
const fakeName="QA_PRIVATE_CUSTOMER",fakePhone="01012345678",fakeEmail="qa-private@example.invalid";
const cookie=(id?:string)=>id?"vock_session="+signAccess("admin",id,600,0):"";
async function request(path:string,id?:string,body?:unknown,requestOrigin=origin){
 return fetch(origin+path,{method:body===undefined?"GET":"POST",headers:{cookie:cookie(id),...(body===undefined?{}:{"Content-Type":"application/json",origin:requestOrigin})},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:"manual",signal:AbortSignal.timeout(30000)});
}
const report=(id:string|undefined,topic:string,requestOrigin=origin)=>request("/admin/ai/ask",id,{locale:"en",topic},requestOrigin);
const modules=(r:any)=>r.sections.map((s:any)=>s.module);
const metric=(r:any,module:string,label:string)=>r.sections.find((s:any)=>s.module===module)?.metrics.find((m:any)=>m.label===label)?.value;
let passed=0;function pass(label:string){console.log("PASS studio manager: "+label);passed++}
async function main(){
 assert.equal(await db.booking.count(),0);
 const passwordHash=await hashPassword(randomBytes(32).toString("hex"));
 await db.teamMember.createMany({data:[{id:owner,isOwner:true,canTeam:true,canBookings:true,canQuotations:true},{id:manager,canTeam:true,canBookings:true},{id:quoting,canTeam:true,canBookings:true,canQuotations:true},{id:staff,canBookings:true},{id:locked,canTeam:true,canBookings:true,mustChangePassword:true}].map(u=>({...u,name:u.id,username:u.id,passwordHash}))});
 await db.aiControl.create({data:{id:"main",managerEnabled:true,customerEnabled:false,managerTopics,customerTopics:[],modelMonthlyLimit:0}});
 await db.set.create({data:{id:"qa-ai-set",slug:"qa-ai-set",name:"Test",tag:"synthetic",description:"Synthetic",amenities:"[]",images:"[]"}});
 await db.pricingCategory.create({data:{id:"qa-ai-category",key:"qa-ai-category",label:"Synthetic",includes:"[]"}});
 const b={setId:"qa-ai-set",categoryId:"qa-ai-category",tierHours:2,customerName:fakeName,customerPhone:fakePhone,customerEmail:fakeEmail,date:past,startTime:"10:00",price:1000,depositAmount:200};
 await db.booking.createMany({data:[{...b,id:"qa-past",status:"confirmed"},{...b,id:"qa-cancelled",customerPhone:"01012345679",status:"cancelled",archivedAt:today},{...b,id:"qa-returning-past",customerPhone:"01012345670",status:"confirmed"},{...b,id:"qa-returning-today",customerPhone:"01012345670",date:today,status:"confirmed"},{...b,id:"qa-new-today",customerPhone:"01012345671",date:today,startTime:"15:00",status:"confirmed"}]});
 await db.whatsAppControl.create({data:{id:"main",paused:true,automatic:false,manual:false}});
 await db.whatsAppMessage.createMany({data:[
 {id:"qa-confirmed-delivery",dedupeKey:"qa-confirmed-delivery",actorId:owner,kind:"booking_confirmed",sourceId:"qa-past",recipient:"201000001111",templateName:"synthetic",status:"delivered",estimatedMicros:4000,month:day.slice(0,7),consentSource:"synthetic"},
 {id:"qa-confirmed-unknown",dedupeKey:"qa-confirmed-unknown",actorId:owner,kind:"booking_confirmed",sourceId:"qa-returning-past",recipient:"201000002222",templateName:"synthetic",status:"unknown",estimatedMicros:4000,month:day.slice(0,7),consentSource:"synthetic"},
 {id:"qa-test-failed",dedupeKey:"qa-test-failed",actorId:owner,kind:"production_test",sourceId:"qa-test",recipient:"201000003333",templateName:"synthetic",status:"failed",estimatedMicros:4000,month:day.slice(0,7),consentSource:"synthetic"}]});
 const controlBefore=await db.whatsAppControl.findUnique({where:{id:"main"}}),bookingBefore=await db.booking.count(),messagesBefore=await db.whatsAppMessage.count();
 for(const id of [undefined,staff,locked])assert.equal((await report(id,"overview")).status,403);pass("anonymous, ordinary staff and reset-required user forbidden");
 const a=await report(owner,"overview");assert.equal(a.status,200);const o=await a.json();
 assert.deepEqual(modules(o),["bookings","finance","quotations","editing","marketing","health"]);
 assert.equal(o.modelCalls,0);assert.equal(metric(o,"editing","Repeat-booking candidates"),"1");assert.equal(metric(o,"bookings","Confirmed today"),"2");
 assert.equal(metric(o,"bookings","Days without confirmed sessions in next 7 days"),"6");assert.ok(o.alerts.some((x:any)=>x.id==="schedule-review"));
 assert.equal(metric(o,"bookings","Confirmed sessions by service · last 30 complete days"),"Unclassified 2");
 assert.equal(metric(o,"health","Confirmations delivered/read this month"),"1");assert.equal(metric(o,"health","Failed/rejected confirmations this month"),"0");assert.equal(metric(o,"health","Uncertain confirmations"),"1");
 assert.equal(metric(o,"health","Estimated WhatsApp cost · includes tests"),"USD 0.0120");
 assert.ok(o.alerts.some((x:any)=>x.id==="crm-repeat")&&o.alerts.some((x:any)=>x.id==="whatsapp-review"));pass("real repeat-candidate and WhatsApp aggregate measures");
 const m=await report(manager,"overview");assert.equal(m.status,200);const scoped=await m.json();assert.deepEqual(modules(scoped),["bookings","editing"]);
 for(const t of ["finance","health","marketing","quotations"])assert.equal((await report(manager,t)).status,403);
 assert.equal((await report(quoting,"quotations")).status,200);pass("manager scope and independent quotation permission");
 for(const data of [o,scoped])for(const privateValue of [fakeName,fakePhone,fakeEmail,"201000001111","qa-past"])assert.ok(!JSON.stringify(data).includes(privateValue));
 const page=await request("/admin/ai",manager);assert.equal(page.status,200);const html=(await page.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");assert.ok(html.includes("Delegated manager")&&!html.includes("AI controls & audit")&&!html.includes("Executive control room"));
 const ownerPage=await request("/admin/ai",owner);assert.equal(ownerPage.status,200);const ownHtml=(await ownerPage.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"");assert.ok(ownHtml.includes("Executive control room")||ownHtml.includes("غرفة الإدارة"));
 assert.equal((await request("/admin/ai/chat",manager,{locale:"en",messages:[{role:"user",content:"Overview"}]})).status,403);assert.equal((await request("/admin/ai/control",manager,{action:"request",kind:"booking_review"})).status,403);pass("no customer data, owner settings or model chat exposed");
 assert.equal((await report(owner,"overview","https://untrusted.example.invalid")).status,400);

 // General Manager real API and database checks. Only the owner may mutate core records.
 const core=(id:string|undefined,body:unknown,requestOrigin=origin)=>request("/admin/ai/core",id,body,requestOrigin);
 const scan={action:"scan",locale:"en"},period=day.slice(0,7);
 for(const id of [undefined,staff,manager,locked])assert.equal((await core(id,scan)).status,403);
 assert.equal((await core(owner,scan,"https://untrusted.example.invalid")).status,400);
 assert.equal((await core(owner,{action:"sendWhatsApp"})).status,400);
 assert.equal(await db.bulbulTask.count(),0);
 const firstScan=await core(owner,scan);assert.equal(firstScan.status,200);const executive=await firstScan.json();
 assert.equal(executive.modelCalls,0);assert.ok(executive.tasks.some((x:any)=>x.key==="past-balances"&&x.status==="open"));assert.ok(executive.goals.every((g:any)=>g.target===null));
 for(const privateValue of [fakeName,fakePhone,fakeEmail,"201000001111","qa-past"])assert.ok(!JSON.stringify(executive).includes(privateValue));
 const firstTask=await db.bulbulTask.findUniqueOrThrow({where:{key:"past-balances"}});
 assert.equal((await core(owner,{action:"review",key:firstTask.key,version:firstTask.version})).status,200);
 assert.equal((await core(owner,{action:"review",key:firstTask.key,version:firstTask.version})).status,409);
 assert.equal((await core(owner,scan)).status,200);
 assert.equal((await db.bulbulTask.findUniqueOrThrow({where:{key:"past-balances"}})).status,"reviewed");
 const goal={action:"goal",key:"monthly_sessions",period,target:20,version:null};
 assert.equal((await core(owner,goal)).status,200);assert.equal((await core(owner,goal)).status,409);
 const goalScan=await core(owner,scan);assert.equal(goalScan.status,200);const goalData=await goalScan.json();
 assert.equal(goalData.goals.find((g:any)=>g.key==="monthly_sessions").target,20);
 assert.equal(goalData.goals.find((g:any)=>g.key==="monthly_sessions").actual,await db.booking.count({where:{status:"confirmed",archivedAt:null,date:{gte:new Date(period+"-01T00:00:00Z"),lt:new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth()+1,1))}}}));
 assert.equal(await db.bulbulDaily.count({where:{day}}),6);
 // Exercise the new decision engine through the authenticated HTTP endpoint:
 // read the same database goals without performing a scan or changing a task.
 const taskCount=await db.bulbulTask.count();
 const ownerChat=(content:string)=>request("/admin/ai/chat",owner,{locale:"en",messages:[{role:"user",content}]});
 const targetReply=await ownerChat("What is our monthly target progress?");
 assert.equal(targetReply.status,200);const targetAnswer=await targetReply.json();
 assert.match(targetAnswer.reply,/Current target progress/);assert.match(targetAnswer.reply,/20/);assert.match(targetAnswer.reply,/gap|met/);assert.equal(targetAnswer.model,null);
 const planReply=await ownerChat("Prioritize today's work");
 assert.equal(planReply.status,200);const planAnswer=await planReply.json();
 assert.match(planAnswer.reply,/Prioritized action plan/);assert.match(planAnswer.reply,/uncertain WhatsApp results/);assert.equal(planAnswer.model,null);
 assert.equal(await db.bulbulTask.count(),taskCount);
 for(const answer of [targetAnswer,planAnswer])for(const privateValue of [fakeName,fakePhone,fakeEmail,"201000001111","qa-past"])assert.ok(!JSON.stringify(answer).includes(privateValue));
 // Exercise conversational selling against the synthetic live public catalogue.
 await db.depositPolicy.upsert({where:{id:"main"},update:{},create:{id:"main",standardPercent:20,lowLocationPercent:50,locationThreshold:1000,minimumAmount:0}});
 await db.pricingCategory.create({data:{id:"qa-sales-location",key:"location",label:"لوكيشن",labelEn:"Studio rental",includes:"[]",tiers:{create:[{id:"qa-sales-tier",hours:2,price:750,original:750},{id:"qa-sales-tier-1",hours:1,price:400,original:500},{id:"qa-sales-tier-4",hours:4,price:1450,original:1600}]}}});
 await db.aiControl.update({where:{id:"main"},data:{customerEnabled:true,customerTopics:["catalog","location","booking"],version:{increment:1}}});
 const saleInput={locale:"en",messages:[{role:"user",content:"I need a location for 2 hours with a budget of 1000 EGP"}]};
 const saleReply=await request("/api/assistant/chat",undefined,saleInput);
 const sale=await saleReply.json();assert.equal(saleReply.status,200,"Synthetic sales response: "+String(sale.error??"unexpected"));
 const feedbackPath="/api/assistant/feedback";
 const vote={token:sale.feedback,vote:"misread"};
 assert.equal((await request(feedbackPath,undefined,{...vote,text:"not allowed"})).status,400);
 assert.equal((await request(feedbackPath,undefined,{...vote,token:vote.token+"x"})).status,403);
 assert.equal((await request(feedbackPath,undefined,{...vote,token:targetAnswer.feedback})).status,403);
 assert.equal((await request(feedbackPath,owner,{token:targetAnswer.feedback,vote:"helpful"})).status,200);
 const codes=await Promise.all([1,2].map(async()=> (await request(feedbackPath,undefined,vote)).status));
 assert.deepEqual(codes.sort(),[200,409]);
 assert.equal((await db.aiUsageHour.aggregate({_sum:{hits:true},where:{audience:"customer",outcome:"quality_misread"}}))._sum.hits,1);
 pass("anonymous feedback, signed receipt, concurrent replay and owner isolation");
 assert.match(sale.reply,/duration matches/);assert.match(sale.verified[0].value,/750 EGP/);assert.equal(sale.model,null);assert.equal(sale.actions[0].kind,"book");
 const close=await request("/api/assistant/chat",undefined,{...saleInput,messages:[...saleInput.messages,{role:"assistant",content:sale.reply},{role:"user",content:"تمام احجز"}]});
 const closeAnswer=await close.json();assert.equal(close.status,200,"Synthetic closing response: "+String(closeAnswer.error??"unexpected"));assert.equal(closeAnswer.actions[0].kind,"book");assert.match(closeAnswer.verified[0].value,/٧٥٠ جنيه/);assert.equal(closeAnswer.model,null);
 // Regression from the actual customer screenshot: alternatives, offers,
 // and a correction in the SAME conversation. Real active catalogue prices.
 const dialogue:{role:"user"|"assistant";content:string}[]=[{role:"user",content:"عايز ساعتين لوكيشن ومعايا الف جنيه"},{role:"assistant",content:sale.reply}];
 const ask=async(content:string)=>{
  dialogue.push({role:"user",content});
  const r=await request("/api/assistant/chat",undefined,{locale:"ar",messages:[...dialogue]});
  const answer=await r.json();assert.equal(r.status,200,"Customer conversation: "+String(answer.error??"unexpected"));
  dialogue.push({role:"assistant",content:answer.reply});
  return answer;
 };
 const alternatives=await ask("طيب اى البدائل");
 assert.match(alternatives.reply,/٤٠٠ جنيه/);assert.match(alternatives.reply,/تغيير في المدة/);assert.doesNotMatch(alternatives.reply,/١٬٤٥٠ جنيه|ممكن توضح قصدك/);
 const offers=await ask("اى العروض المتاحة حاليا");
 assert.match(offers.reply,/٤٠٠ جنيه بدل ٥٠٠ جنيه/);assert.match(offers.reply,/١٬٤٥٠ جنيه بدل ١٬٦٠٠ جنيه/);assert.doesNotMatch(offers.reply,/التوافر بيتأكد من شاشة الحجز/);
 // Simulate the prior broken reply to ensure recovery uses the USER question.
 dialogue[dialogue.length-1].content="التوافر بيتأكد من شاشة الحجز.";
 const repaired=await ask("لا انت مش فاهمنى");
 assert.match(repaired.reply,/حقك عليّ/);assert.match(repaired.reply,/٤٠٠ جنيه بدل ٥٠٠ جنيه/);assert.doesNotMatch(repaired.reply,/ممكن توضح قصدك/);
 assert.equal(repaired.model,null);
 assert.ok(repaired.actions.every((a:any)=>!a.external));
 const repeated=await request("/api/assistant/chat",undefined,{locale:"ar",messages:[{role:"user",content:"اى العروض المتاحة حاليا"},{role:"assistant",content:(await (await request("/api/assistant/chat",undefined,{locale:"ar",messages:[{role:"user",content:"اى العروض المتاحة حاليا"}]})).json()).reply},{role:"user",content:"لا انت مش فاهمنى"}]});
 assert.equal(repeated.status,200);
 const clarify=await repeated.json();assert.match(clarify.reply,/عروض نفس الخدمة.*كل عروض/);assert.deepEqual(clarify.actions,[]);

 console.log("PASS screenshot sales dialogue: contextual alternatives, current promotions from live test catalogue, correction and no fabricated discounts.");
 await db.aiControl.update({where:{id:"main"},data:{customerEnabled:false,customerTopics:[],version:{increment:1}}});
 console.log("PASS business intelligence: scoped owner goals and prioritized plan; natural-language customer quotation and closing against disposable live DB, no actions executed.");

 // Change one synthetic source, not actual operational data: source clearance, then recurrence.
 await db.studioIncident.create({data:{hour:today,operation:"qa-core",code:"synthetic",hits:1,lastSeen:new Date(Date.now()-1000)}});
 assert.equal((await core(owner,scan)).status,200);
 assert.equal((await db.bulbulTask.findUniqueOrThrow({where:{key:"health-review"}})).status,"open");
 await db.studioIncident.update({where:{hour_operation_code:{hour:today,operation:"qa-core",code:"synthetic"}},data:{lastSeen:new Date(Date.now()-2*86400000)}});
 assert.equal((await core(owner,scan)).status,200);
 assert.equal((await db.bulbulTask.findUniqueOrThrow({where:{key:"health-review"}})).status,"cleared");
 await db.studioIncident.update({where:{hour_operation_code:{hour:today,operation:"qa-core",code:"synthetic"}},data:{lastSeen:new Date(Date.now()-1000)}});
 assert.equal((await core(owner,scan)).status,200);
 const recur=await db.bulbulTask.findUniqueOrThrow({where:{key:"health-review"}});
 assert.equal(recur.status,"open");assert.equal(recur.occurrences,2);
 pass("executive core authorization, owner goals, acknowledgement, source clearing/recurrence, history and no PII");

 // Scheduler and workflow use the real HTTP routes and a disposable fixture database.
 const ops=(id:string|undefined,body:unknown,requestOrigin=origin)=>request("/admin/bulbul/work",id,body,requestOrigin);
 const sched=(secret?:string)=>fetch(origin+"/api/bulbul/scheduled",{method:"POST",headers:secret?{Authorization:"Bearer "+secret}:{},signal:AbortSignal.timeout(30000)});
 const secret=process.env.CRON_SECRET!;assert.match(secret,/^[a-f0-9]{64}$/);
 await db.bulbulScheduleControl.create({data:{id:"main"}});
 assert.equal((await sched()).status,401);assert.equal((await sched("wrong")).status,401);
 assert.equal((await (await sched(secret)).json()).result,"paused");
 assert.equal((await ops(staff,{action:"toggle",enabled:true,version:0})).status,403);
 assert.equal((await ops(owner,{action:"toggle",enabled:true,version:0})).status,200);
 const parallel=await Promise.all([sched(secret),sched(secret)]);assert.ok(parallel.every(r=>r.status===200));
 const results=await Promise.all(parallel.map(r=>r.json()));assert.deepEqual(results.map(r=>r.result).sort(),["duplicate","success"]);
 assert.equal(await db.bulbulScheduleRun.count(),1);assert.equal((await db.bulbulScheduleRun.findFirst())?.available,6);
 assert.equal((await ops(owner,{action:"toggle",enabled:false,version:1})).status,200);
 assert.equal((await (await sched(secret)).json()).result,"paused");
 pass("authenticated unattended scheduler, default pause, owner kill switch and atomic deduplication");

 for(const id of [undefined,locked])assert.equal((await ops(id,{action:"view"})).status,403);
 assert.equal((await ops(owner,{action:"view"},"https://untrusted.example.invalid")).status,400);
 await db.studioEdit.create({data:{booking:"qa-past",editor:"QA editor",reels:1,episodes:0,due:past.toISOString().slice(0,10),stage:"editing",version:0}});
 assert.equal((await core(owner,scan)).status,200);
 const task=await db.bulbulTask.findUniqueOrThrow({where:{key:"editing-late"}});
 const assign={action:"assign",taskKey:task.key,occurrence:task.occurrences,taskVersion:task.version,replaceVersion:null,assigneeId:staff,dueDay:day};
 const health=await db.bulbulTask.findUniqueOrThrow({where:{key:"health-review"}});
 assert.equal((await ops(owner,{...assign,taskKey:health.key,occurrence:health.occurrences,taskVersion:health.version})).status,409);
 assert.equal((await ops(staff,assign)).status,403);
 assert.equal((await ops(owner,assign)).status,200);
 assert.equal((await ops(owner,assign)).status,409);
 const w=await db.bulbulAssignment.findUniqueOrThrow({where:{taskKey_occurrence:{taskKey:task.key,occurrence:task.occurrences}}});
 const assigneeView=await (await ops(staff,{action:"view"})).json();
 assert.equal(assigneeView.owner,false);assert.equal(assigneeView.scheduler,null);assert.deepEqual(assigneeView.people,[]);assert.deepEqual(assigneeView.candidates,[]);assert.equal(assigneeView.assignments.length,1);assert.equal(assigneeView.assignments[0].id,w.id);assert.deepEqual(assigneeView.assignments[0].events,[]);
 const otherView=await (await ops(manager,{action:"view"})).json();assert.equal(otherView.assignments.length,0);
 for(const privateValue of [fakeName,fakePhone,fakeEmail,"201000001111","qa-past"])assert.ok(!JSON.stringify(assigneeView).includes(privateValue));
 const workpage=await request("/admin/bulbul",staff);assert.equal(workpage.status,200);
 assert.ok((await workpage.text()).includes("My Bulbul assignments"));
 assert.equal((await ops(manager,{action:"start",id:w.id,version:0})).status,403);
 assert.equal((await ops(staff,{action:"start",id:w.id,version:0})).status,200);
 assert.equal((await ops(staff,{action:"submit",id:w.id,version:0})).status,409);
 assert.equal((await ops(staff,{action:"submit",id:w.id,version:1})).status,200);
 assert.equal((await ops(staff,{action:"complete",id:w.id,version:2})).status,409);
 assert.equal((await ops(owner,{action:"complete",id:w.id,version:2})).status,409);
 await db.studioEdit.update({where:{booking:"qa-past"},data:{stage:"delivered"}});
 assert.equal((await core(owner,scan)).status,200);
 const verifiedView=await (await ops(owner,{action:"view"})).json();assert.equal(verifiedView.assignments.find((x:any)=>x.id===w.id).canComplete,true);
 assert.equal((await ops(owner,{action:"complete",id:w.id,version:2})).status,200);
 assert.equal((await db.bulbulAssignment.findUniqueOrThrow({where:{id:w.id}})).status,"completed");
 assert.equal(await db.bulbulAssignmentEvent.count({where:{assignmentId:w.id}}),4);
 pass("owner approval, scoped staff work, stale versions, verified completion and append-only events");
 const repeat=await db.bulbulTask.findUniqueOrThrow({where:{key:"crm-repeat"}});
 const repeatAssign={...assign,taskKey:repeat.key,occurrence:repeat.occurrences,taskVersion:repeat.version};
 assert.equal((await ops(owner,repeatAssign)).status,200);
 const repeatRow=await db.bulbulAssignment.findUniqueOrThrow({where:{taskKey_occurrence:{taskKey:repeat.key,occurrence:repeat.occurrences}}});
 assert.equal((await ops(owner,{action:"cancel",id:repeatRow.id,version:0})).status,200);
 assert.equal((await ops(owner,{...repeatAssign,replaceVersion:1,assigneeId:manager})).status,200);
 assert.equal((await db.bulbulAssignment.findUniqueOrThrow({where:{id:repeatRow.id}})).assigneeId,manager);
 assert.equal((await ops(staff,{action:"start",id:repeatRow.id,version:2})).status,403);
 assert.equal(await db.bulbulAssignmentEvent.count({where:{assignmentId:repeatRow.id}}),3);
 pass("cancel and reassign preserve audit history and revoke former assignee access");
 await db.aiControl.update({where:{id:"main"},data:{managerTopics:["overview","bookings"],version:{increment:1}}});
 const narrowedCore=await core(owner,scan);assert.equal(narrowedCore.status,200);const narrowedExecutive=await narrowedCore.json();assert.ok(narrowedExecutive.tasks.every((x:any)=>x.module==="bookings")&&narrowedExecutive.goals.length===0&&narrowedExecutive.history.every((x:any)=>x.module==="bookings"));assert.equal((await core(owner,{...goal,version:0})).status,409);
 const scopedWork=await (await ops(manager,{action:"view"})).json();assert.equal(scopedWork.assignments.length,0);assert.equal((await ops(manager,{action:"start",id:repeatRow.id,version:2})).status,403);
 const narrowed=await report(manager,"overview");assert.equal(narrowed.status,200);assert.deepEqual(modules(await narrowed.json()),["bookings"]);assert.equal((await report(manager,"editing")).status,403);pass("origin and owner module switch enforced");
 assert.equal(await db.booking.count(),bookingBefore);assert.equal(await db.whatsAppMessage.count(),messagesBefore);assert.deepEqual(await db.whatsAppControl.findUnique({where:{id:"main"}}),controlBefore);assert.equal(await db.whatsAppJob.count(),0);assert.equal(await db.aiUsageHour.count({where:{outcome:"model_reserved"}}),0);pass("no business/WhatsApp or model reservation side effects");
 console.log("Studio Manager role acceptance: "+passed+"/10 checks passed.");
}
main().catch(e=>{console.error(e instanceof Error?e.stack:"Manager integration failed");process.exitCode=1}).finally(()=>db.$disconnect());
