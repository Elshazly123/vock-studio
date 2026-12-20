export function walletState(remaining:number,expiry:Date,now=new Date()){
 if(expiry<=now)return "expired";
 if(remaining<=0)return "empty";
 return expiry.getTime()-now.getTime()<=7*86400000?"expiring":"active";
}


// Calendar days in Cairo; add to the current date and use end of the resulting day.
export function expiryFromDays(today:string,days:number){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today)||!Number.isInteger(days)||days<1||days>3650)return "";
 const start=new Date(today+"T00:00:00.000Z");
 if(!Number.isFinite(start.getTime())||start.toISOString().slice(0,10)!==today)return "";
 return new Date(start.getTime()+days*86400000).toISOString().slice(0,10);
}

export const PRODUCTION_PACKAGE_HOURS=[10,15,20] as const;
export const walletServiceKeys=["location","reels","podcast"] as const;
export type WalletService=(typeof walletServiceKeys)[number];
export function isProductionService(key:string):key is "reels"|"podcast"{return key==="reels"||key==="podcast";}
export function allowedProductionHours(hours:number){return PRODUCTION_PACKAGE_HOURS.some(h=>h===hours);}
export function walletServiceLabel(key:string){return key==="reels"?"ريلز":key==="podcast"?"بودكاست":"لوكيشن";}
export function productionPackageId(service:"reels"|"podcast",hours:number){return `package-${service}-${hours}`;}
