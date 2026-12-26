import { Prisma } from "@prisma/client";
import {safeLabels} from "./incident-policy";
export function operationalEvent(operation:string,outcome:"ok"|"rejected"|"error",start:number,reason?:string){
 const label=safeLabels(operation,reason);
 const data={type:"vock.operation",operation:label.operation,outcome,durationMs:Math.max(0,Date.now()-start),...(reason?{reason:reason==="rate_limit"||reason==="occupied"?reason:label.code}:{})};
 if(outcome==="error")console.error(JSON.stringify(data));
 else if(outcome==="rejected"||data.durationMs>=1000)console.warn(JSON.stringify(data));
 else console.info(JSON.stringify(data));
}
export function safeFailureCode(error:unknown){
 if(error instanceof Prisma.PrismaClientKnownRequestError&&/^P\d{4}$/.test(error.code))return safeLabels(null,error.code).code;
 if(error instanceof Prisma.PrismaClientInitializationError&&/^P\d{4}$/.test(error.errorCode??""))return safeLabels(null,error.errorCode).code;
 if(error instanceof Error&&["TimeoutError","AbortError"].includes(error.name))return "timeout";
 return "unexpected";
}
