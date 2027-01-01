import test from "node:test";
import assert from "node:assert/strict";
import {buildGoalViews,nextTask,parseCoreCommand,successfulModules,type TaskMemory} from "../src/lib/bulbul-core-policy";
import type {ManagerAlert,ManagerReport,ManagerState} from "../src/lib/studio-manager-policy";
const at=(n:number)=>new Date(Date.UTC(2026,11,29,0,0,n));
const alert:ManagerAlert={id:"editing-late",module:"editing",severity:"urgent",title:"Overdue",reason:"3",action:"Review",href:"/admin?section=jobs"};
const init=()=>({key:alert.id,module:alert.module,...nextTask(undefined,alert,at(1))!});
test("new goals are unset and scope excludes owner-disabled modules",()=>{
 const v=buildGoalViews(["editing"],{},[],"en");
 assert.deepEqual(v.map(x=>x.key),["overdue_edits","overdue_followups"]);
 assert.ok(v.every(x=>x.state==="not_set"&&x.actual===null&&x.target===null));
});
test("correct cash including refunds, not nominal value; unmet gap and zero ceiling",()=>{
 const data:ManagerState={finance:{monthSessions:4,monthValue:20000,pastDueCount:1,pastDueAmount:1000,bookingReceived:1000,bookingRefunded:1200,walletReceived:200,walletRefunded:100},editing:{leadToday:0,leadLate:0,leadUnassigned:0,editToday:1,editLate:3,editUnassigned:1,rebookCandidates:0}};
 const goals=buildGoalViews(["finance","editing"],data,[{key:"monthly_cash",target:1000,version:0},{key:"overdue_edits",target:0,version:1},{key:"overdue_followups",target:0,version:2}],"en");
 assert.equal(goals.find(g=>g.key==="monthly_cash")?.actual,-100);
 assert.equal(goals.find(g=>g.key==="monthly_cash")?.gap,1100);
 assert.equal(goals.find(g=>g.key==="overdue_edits")?.gap,3);
 assert.equal(goals.find(g=>g.key==="overdue_followups")?.state,"met");
 assert.equal(buildGoalViews(["finance"],{},[{key:"monthly_cash",target:1,version:0}],"en")[1].state,"unavailable")
});
test("new task opens, reviewed persists, verified absence clears, recurrence reopens once",()=>{
 const first=init();
 const reviewed:TaskMemory={...first,status:"reviewed",reviewedAt:at(2),reviewedBy:"owner",version:1};
 const still={...reviewed,...nextTask(reviewed,alert,at(3))!};
 assert.equal(still.status,"reviewed");assert.equal(still.occurrences,1);
 const cleared={...still,...nextTask(still,undefined,at(4))!};
 assert.equal(cleared.status,"cleared");assert.equal(cleared.clearedAt?.getTime(),at(4).getTime());
 assert.equal(nextTask(cleared,undefined,at(5)),null);
 const reopened={...cleared,...nextTask(cleared,alert,at(6))!};
 assert.equal(reopened.status,"open");assert.equal(reopened.occurrences,2);assert.equal(reopened.reviewedBy,null);
 assert.equal(nextTask(reopened,alert,at(5)),null);assert.equal(nextTask(reopened,alert,at(6)),null)
});
test("severity change reopens reviewed priority but does not inflate recurrence",()=>{
 const old={...init(),severity:"watch",status:"reviewed",reviewedAt:at(1),reviewedBy:"owner",version:1};
 const n=nextTask(old,alert,at(2))!;
 assert.equal(n.status,"open");assert.equal(n.occurrences,1);assert.equal(n.version,2)
});
test("only completed module reads participate in reconciliation",()=>{
 const report={sections:[{module:"editing"},{module:"finance"}],unavailable:["finance"]} as ManagerReport;
 assert.deepEqual(successfulModules(report),["editing"]);
});
test("strict commands, no arbitrary action or unbounded targets",()=>{
 const good={action:"goal",key:"overdue_edits",target:0,version:null,period:"2026-12"};
 assert.deepEqual(parseCoreCommand(good),good);
 for(const v of [{...good,target:-1},{...good,target:1.2},{...good,target:1e9},{...good,key:"monthly_cash"},{...good,period:"2026-13"},{...good,bookingId:"secret"},{...good,version:"1"},{action:"sendWhatsApp"},{action:"scan",locale:"en",scope:"all"},{action:"review",key:"../../../foo",version:0}])assert.equal(parseCoreCommand(v),null);
 assert.deepEqual(parseCoreCommand({action:"review",key:"editing-late",version:0}),{action:"review",key:"editing-late",version:0});
});
