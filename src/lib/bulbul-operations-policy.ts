import type {ManagerModule} from "./studio-manager-policy";
export type WorkActor={id:string;isOwner:boolean;canBookings:boolean;canQuotations:boolean};
export const activeWorkStates=["assigned","in_progress","submitted"] as const;
export const terminalWorkStates=["completed","cancelled"] as const;
export type WorkStatus=typeof activeWorkStates[number]|typeof terminalWorkStates[number];
export type WorkAction="start"|"submit"|"return"|"complete"|"cancel";
export function workModules(actor:WorkActor):ManagerModule[]{
 if(actor.isOwner)return ["bookings","finance","quotations","editing","marketing","health"];
 return [...(actor.canBookings?["bookings","editing"] as const:[]),...(actor.canQuotations?["quotations"] as const:[])];
}
export function canWork(actor:WorkActor,scope:readonly ManagerModule[],module:string){return scope.includes(module as ManagerModule)&&workModules(actor).includes(module as ManagerModule)}
export function workTransition(status:string,action:WorkAction,owner:boolean,isAssignee:boolean,sourceVerified:boolean):{status:WorkStatus;event:string}|null{
 if(isAssignee&&status==="assigned"&&action==="start")return {status:"in_progress",event:"started"};
 if(isAssignee&&status==="in_progress"&&action==="submit")return {status:"submitted",event:"submitted"};
 if(owner&&status==="submitted"&&action==="return")return {status:"in_progress",event:"returned"};
 if(owner&&status==="submitted"&&action==="complete"&&sourceVerified)return {status:"completed",event:"completed"};
 if(owner&&activeWorkStates.some(s=>s===status)&&action==="cancel")return {status:"cancelled",event:"cancelled"};
 return null;
}
export const SLOT_MS=2*60*60*1000;
export const SOURCE_MAX_AGE_MS=3*60*60*1000;
export function scheduleSlot(now:Date){return Math.floor(now.getTime()/SLOT_MS)}
export function canVerifyCompletion(task:{status:string;occurrences:number}|null,work:{occurrence:number;submittedAt:Date|null},lastValidRead:Date|null,now:Date){
 return !!task&&task.status==="cleared"&&task.occurrences===work.occurrence&&!!work.submittedAt&&!!lastValidRead&&lastValidRead>=work.submittedAt&&lastValidRead<=now&&now.getTime()-lastValidRead.getTime()<=SOURCE_MAX_AGE_MS;
}
export function dateWithin(day:string,today:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!/^\d{4}-\d{2}-\d{2}$/.test(today))return false;
 const d=new Date(day+"T00:00:00Z"),start=new Date(today+"T00:00:00Z");
 if(!Number.isFinite(d.getTime())||!Number.isFinite(start.getTime())||d.toISOString().slice(0,10)!==day)return false;
 return d>=start&&d.getTime()-start.getTime()<=90*86400000;
}
export type OperationCommand={action:"view"}|{action:"toggle";enabled:boolean;version:number}|{action:"assign";taskKey:string;occurrence:number;taskVersion:number;replaceVersion:number|null;assigneeId:string;dueDay:string}|{action:WorkAction;id:string;version:number};
export function parseOperationCommand(v:unknown):OperationCommand|null{
 if(!v||typeof v!=="object"||Array.isArray(v))return null;
 const o=v as Record<string,unknown>,exact=(keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const int=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<2147483647;
 const identifier=(x:unknown):x is string=>typeof x==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(x);
 if(o.action==="view"&&exact(["action"]))return {action:"view"};
 if(o.action==="toggle"&&exact(["action","enabled","version"])&&typeof o.enabled==="boolean"&&int(o.version))return {action:"toggle",enabled:o.enabled,version:o.version};
 if(o.action==="assign"&&exact(["action","taskKey","occurrence","taskVersion","replaceVersion","assigneeId","dueDay"])&&identifier(o.taskKey)&&int(o.occurrence)&&o.occurrence>0&&int(o.taskVersion)&&(o.replaceVersion===null||int(o.replaceVersion))&&identifier(o.assigneeId)&&typeof o.dueDay==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(o.dueDay))return {action:"assign",taskKey:o.taskKey,occurrence:o.occurrence,taskVersion:o.taskVersion,replaceVersion:o.replaceVersion,assigneeId:o.assigneeId,dueDay:o.dueDay};
 if(typeof o.action==="string"&&["start","submit","return","complete","cancel"].includes(o.action)&&exact(["action","id","version"])&&identifier(o.id)&&int(o.version))return {action:o.action as WorkAction,id:o.id,version:o.version};
 return null;
}
export function scheduleConfigured(env:Record<string,string|undefined>){
 if(env.VOCK_BULBUL_BACKGROUND_ENABLED!=="1"||!env.CRON_SECRET||!/^[A-Za-z0-9_-]{32,128}$/.test(env.CRON_SECRET))return false;
 if(env.VERCEL==="1")return (env.VERCEL_ENV==="preview"&&env.VERCEL_GIT_COMMIT_REF==="vock-portfolio-v2")||(env.VERCEL_ENV==="production"&&env.VERCEL_GIT_COMMIT_REF==="main");
 // Only the exact disposable local integration runner is allowed without Vercel.
 return env.GITHUB_ACTIONS==="true"&&env.GITHUB_REPOSITORY==="Elshazly123/vock-studio"&&env.DATABASE_URL==="postgresql://qa:qa@127.0.0.1:5432/vock_role_qa?schema=public";
}
