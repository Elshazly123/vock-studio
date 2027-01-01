import {customerTopics,managerTopics,MONTHLY_MODEL_CALLS,gatewayEnabled,managerReportTopics,type ReportActor,type CustomerTopic,type ManagerTopic} from "./ai-assistant-policy";
export const approvalKinds=["booking_review","price_review","collection_review","customer_followup"] as const;
export type ApprovalKind=typeof approvalKinds[number];
export type ApprovalStatus="pending"|"approved"|"rejected";
export type Audience="owner"|"customer";
export type Topic=CustomerTopic|ManagerTopic;
export type Control={managerEnabled:boolean;customerEnabled:boolean;managerTopics:string[];customerTopics:string[];modelMonthlyLimit:number;version:number};
export function scopedManagerReportControl(c:Control,user:ReportActor):Control {
 const allowed=new Set(managerReportTopics(user));
 return {...c,managerTopics:c.managerTopics.filter(t=>allowed.has(t as ManagerTopic))};
}
export function allowedTopic(c:Control,audience:Audience,topic:Topic){return audience==="owner"?c.managerEnabled&&c.managerTopics.includes(topic)&&managerTopics.includes(topic as ManagerTopic):c.customerEnabled&&c.customerTopics.includes(topic)&&customerTopics.includes(topic as CustomerTopic)}
export function permittedModelCalls(c:Control,env:Record<string,string|undefined>){
 // The database limit is externally provisioned, defaults to zero and the app
 // runtime explicitly has no UPDATE privilege on this column.
 return (gatewayEnabled(env)||(env.VOCK_CHAT_MODEL_ENABLED==="1"&&env.VERCEL_ENV==="preview"&&env.VERCEL_GIT_COMMIT_REF==="vock-portfolio-v2"&&env.VERCEL==="1"))&&Number.isInteger(c.modelMonthlyLimit)&&c.modelMonthlyLimit>0?Math.min(c.modelMonthlyLimit,MONTHLY_MODEL_CALLS):0;
}
function validTopics(v:unknown,allowed:readonly string[]):v is string[]{return Array.isArray(v)&&v.length<=allowed.length&&v.every(x=>typeof x==="string"&&allowed.includes(x))&&new Set(v).size===v.length}
function exact(o:Record<string,unknown>,keys:string[]){return Object.keys(o).length===keys.length&&keys.every(key=>Object.hasOwn(o,key))}
export function parseControlCommand(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const o=value as Record<string,unknown>;
 if(o.action==="settings"&&exact(o,["action","managerEnabled","customerEnabled","managerTopics","customerTopics","version"])&&typeof o.managerEnabled==="boolean"&&typeof o.customerEnabled==="boolean"&&validTopics(o.managerTopics,managerTopics)&&validTopics(o.customerTopics,customerTopics)&&typeof o.version==="number"&&Number.isSafeInteger(o.version)&&o.version>=0&&o.version<2147483647)
  return {action:"settings" as const,managerEnabled:o.managerEnabled,customerEnabled:o.customerEnabled,managerTopics:o.managerTopics,customerTopics:o.customerTopics,version:o.version};
 if(o.action==="request"&&exact(o,["action","kind"])&&typeof o.kind==="string"&&approvalKinds.includes(o.kind as ApprovalKind))return {action:"request" as const,kind:o.kind as ApprovalKind};
 if(o.action==="decision"&&exact(o,["action","id","decision"])&&typeof o.id==="string"&&/^[0-9a-f-]{36}$/.test(o.id)&&(o.decision==="approved"||o.decision==="rejected"))return {action:"decision" as const,id:o.id,decision:o.decision as "approved"|"rejected"};
 return null;
}
