export function walletState(remaining:number,expiry:Date,now=new Date()){
 if(expiry<=now)return "expired";
 if(remaining<=0)return "empty";
 return expiry.getTime()-now.getTime()<=7*86400000?"expiring":"active";
}
