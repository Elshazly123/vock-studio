import { Prisma } from "@prisma/client";
export function operationalEvent(operation:string,outcome:"ok"|"rejected"|"error",start:number,reason?:string){
 // Allowlisted labels only: never include request data, SQL, cookies, emails, tokens or raw exception messages.
 const data={type:"vock.operation",operation,outcome,durationMs:Math.max(0,Date.now()-start),...(reason?{reason}:{})};
 if(outcome==="error")console.error(JSON.stringify(data));
 else if(outcome==="rejected"||data.durationMs>=1000)console.warn(JSON.stringify(data));
 else console.info(JSON.stringify(data));
}
export function safeFailureCode(error:unknown){
 if(error instanceof Prisma.PrismaClientKnownRequestError&&/^P\d{4}$/.test(error.code))return error.code;
 if(error instanceof Prisma.PrismaClientInitializationError&&/^P\d{4}$/.test(error.errorCode??""))return error.errorCode!;
 return "unexpected";
}
