import type {ManagerAlert,ManagerModule,ManagerState,ManagerReport} from "./studio-manager-policy";
import type {Language} from "./ai-assistant-policy";

export const goalDefinitions=[
 {key:"monthly_sessions",module:"finance",direction:"min",unit:"count",ar:"جلسات مؤكدة هذا الشهر",en:"Confirmed sessions this month"},
 {key:"monthly_cash",module:"finance",direction:"min",unit:"EGP",ar:"صافي التحصيل المسجل هذا الشهر",en:"Net recorded cash this month"},
 {key:"accepted_quotes",module:"quotations",direction:"min",unit:"count",ar:"عروض مقبولة هذا الشهر",en:"Accepted quotations this month"},
 {key:"overdue_edits",module:"editing",direction:"max",unit:"count",ar:"الحد الأقصى لتسليمات المونتاج المتأخرة",en:"Maximum overdue editing deliveries"},
 {key:"overdue_followups",module:"editing",direction:"max",unit:"count",ar:"الحد الأقصى لمتابعات العملاء المتأخرة",en:"Maximum overdue client follow-ups"},
] as const;
export type GoalKey=typeof goalDefinitions[number]["key"];
export type GoalConfig={key:string;target:number;version:number};
export type GoalView={key:GoalKey;label:string;direction:"min"|"max";unit:"count"|"EGP";target:number|null;version:number|null;actual:number|null;gap:number|null;state:"not_set"|"unavailable"|"met"|"pending"};
export function goalModule(key:string){return goalDefinitions.find(g=>g.key===key)?.module}
export function buildGoalViews(scope:readonly ManagerModule[],data:ManagerState,goals:GoalConfig[],locale:Language):GoalView[]{
 const values:Record<GoalKey,number|undefined>={
  monthly_sessions:data.finance?.monthSessions,
  monthly_cash:data.finance?Math.round((data.finance.bookingReceived+data.finance.walletReceived-data.finance.bookingRefunded-data.finance.walletRefunded)*100)/100:undefined,
  accepted_quotes:data.quotations?.acceptedThisMonth,
  overdue_edits:data.editing?.editLate,
  overdue_followups:data.editing?.leadLate,
 };
 return goalDefinitions.filter(g=>scope.includes(g.module)).map(g=>{
  const config=goals.find(x=>x.key===g.key),raw=values[g.key],actual=typeof raw==="number"&&Number.isFinite(raw)?raw:null,target=config?.target??null;
  const gap=actual===null||target===null?null:Math.round(Math.max(0,g.direction==="min"?target-actual:actual-target)*100)/100;
  return {key:g.key,label:g[locale],unit:g.unit,direction:g.direction,target,version:config?.version??null,actual,gap,state:target===null?"not_set":actual===null?"unavailable":gap===0?"met":"pending"};
 });
}
export type TaskState="open"|"reviewed"|"cleared";
export type TaskMemory={key:string;module:string;severity:string;status:string;occurrences:number;firstSeen:Date;lastSeen:Date;lastChecked:Date;reviewedAt:Date|null;reviewedBy:string|null;clearedAt:Date|null;version:number};
export type TaskUpdate=Omit<TaskMemory,"key"|"module">;
export function nextTask(existing:TaskMemory|undefined,alert:ManagerAlert|undefined,checked:Date):TaskUpdate|null{
 // A failed/disabled module must never call this function to mark a task cleared.
 if(existing&&existing.lastChecked>=checked)return null;
 if(!existing){if(!alert)return null;return {severity:alert.severity,status:"open",occurrences:1,firstSeen:checked,lastSeen:checked,lastChecked:checked,reviewedAt:null,reviewedBy:null,clearedAt:null,version:0}}
 const {key:_key,module:_module,...old}=existing;
 if(!alert)return old.status==="cleared"?null:{...old,status:"cleared",lastChecked:checked,clearedAt:checked,version:old.version+1};
 const reappeared=old.status==="cleared";
 const changed=old.severity!==alert.severity;
 return {...old,lastSeen:checked,lastChecked:checked,severity:alert.severity,
 ...(reappeared||changed?{status:"open",occurrences:old.occurrences+Number(reappeared),reviewedAt:null,reviewedBy:null,clearedAt:null,version:old.version+1}:{})};
}
export function successfulModules(report:ManagerReport){return report.sections.map(s=>s.module).filter(m=>!report.unavailable.includes(m))}
export type CoreCommand={action:"scan";locale:Language}|{action:"goal";key:GoalKey;target:number;version:number|null;period:string}|{action:"review";key:string;version:number};
export function parseCoreCommand(v:unknown):CoreCommand|null{
 if(!v||typeof v!=="object"||Array.isArray(v))return null;
 const o=v as Record<string,unknown>,exact=(keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const version=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0&&x<2147483647;
 if(o.action==="scan"&&exact(["action","locale"])&&(o.locale==="ar"||o.locale==="en"))return {action:"scan",locale:o.locale};
 if(o.action==="goal"&&exact(["action","key","target","version","period"])&&typeof o.key==="string"&&goalModule(o.key)&&typeof o.target==="number"&&Number.isInteger(o.target)&&o.target>=0&&o.target<=100000000&&(o.version===null||version(o.version))&&typeof o.period==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(o.period)){
  const def=goalDefinitions.find(g=>g.key===o.key)!;
  if(def.direction==="min"&&o.target===0)return null;
  return {action:"goal",key:o.key as GoalKey,target:o.target,version:o.version,period:o.period};
 }
 if(o.action==="review"&&exact(["action","key","version"])&&typeof o.key==="string"&&/^[a-z][a-z0-9-]{0,79}$/.test(o.key)&&version(o.version))return {action:"review",key:o.key,version:o.version};
 return null;
}
