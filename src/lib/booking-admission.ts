// Bound simultaneous serializable transactions in each runtime. PostgreSQL constraints
// and transaction retries still protect clients across independent Vercel instances.
export function createAdmissionGate(concurrency:number,maxWaiting:number,waitMs:number){
  if(!Number.isInteger(concurrency)||concurrency<1||!Number.isInteger(maxWaiting)||maxWaiting<0||waitMs<1)throw new Error("Invalid admission settings");
  let active=0;
  const queue:Array<()=>void>=[];
  async function acquire(){
    if(active<concurrency){active++;return;}
    if(queue.length>=maxWaiting)throw new Error("Booking admission queue full");
    await new Promise<void>((resolve,reject)=>{
      const ready=()=>{clearTimeout(timer);resolve();};
      const timer=setTimeout(()=>{
        const index=queue.indexOf(ready);
        if(index>=0){queue.splice(index,1);reject(new Error("Booking admission wait expired"));}
      },waitMs);
      queue.push(ready);
    });
  }
  return async function run<T>(work:()=>Promise<T>):Promise<T>{
    await acquire();
    try{return await work();}
    finally{
      const next=queue.shift();
      if(next)next(); // transfer the occupied slot directly to the oldest waiter
      else active--;
    }
  };
}
export const withBookingAdmission=createAdmissionGate(1,120,30000);
