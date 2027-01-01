// All chat requests remain atomically rate-limited. The old limits now
// protect data-backed requests; a higher, independent ceiling covers cheap
// local conversation. The shared model reservation is unchanged.
export const CHAT_REQUEST_LIMITS={
 customer:{totalIp:30,totalGlobal:120,dataIp:8,dataGlobal:60},
 owner:{total:36,data:12}
} as const;
type Limits={ip:(scope:string,max:number)=>Promise<boolean>;key:(scope:string,key:string,max:number,now:Date)=>Promise<boolean>};
export async function takeChatAllowance(ownerId:string|null,tier:"total"|"data",limits:Limits,now=new Date()){
 if(ownerId!==null)return limits.key(tier==="total"?"chat-owner-total":"chat-owner",ownerId,tier==="total"?CHAT_REQUEST_LIMITS.owner.total:CHAT_REQUEST_LIMITS.owner.data,now);
 const c=CHAT_REQUEST_LIMITS.customer;
 return await limits.ip(tier==="total"?"chat-customer-total":"chat-customer",tier==="total"?c.totalIp:c.dataIp)
  &&await limits.key(tier==="total"?"chat-customer-total-global":"chat-customer-global","global",tier==="total"?c.totalGlobal:c.dataGlobal,now);
}
export function retryAfterWindow(now:Date,windowMs:number){
 return Math.max(1,Math.ceil(((Math.floor(now.getTime()/windowMs)+1)*windowMs-now.getTime())/1000));
}
