import {createHmac,timingSafeEqual} from "node:crypto";
export const WALLET_SESSION_MAX=12;
export const WALLET_SESSION_SECONDS=30*60;
export type WalletGrant={id:string;version:number};
export type WalletSession={exp:number;grants:WalletGrant[]};
function validGrant(x:unknown):x is WalletGrant {
 if(!x||typeof x!=="object")return false;
 const g=x as WalletGrant;
 return typeof g.id==="string"&&/^[a-zA-Z0-9_-]{1,80}$/.test(g.id)&&Number.isSafeInteger(g.version)&&g.version>=0;
}
function validSession(x:unknown,now:number):x is WalletSession{
 if(!x||typeof x!=="object")return false;
 const a=x as WalletSession;
 return Number.isSafeInteger(a.exp)&&a.exp>now&&a.exp<=now+WALLET_SESSION_SECONDS+5&&Array.isArray(a.grants)&&a.grants.length>0&&a.grants.length<=WALLET_SESSION_MAX&&a.grants.every(validGrant)&&new Set(a.grants.map(g=>g.id)).size===a.grants.length;
}
const mac=(secret:string,body:string)=>createHmac("sha256",secret).update("vock-wallet-portfolio-v1:"+body).digest();
export function signWalletSession(s:WalletSession,secret:string,now=Math.floor(Date.now()/1000)){
 if(!validSession(s,now))throw Error("Invalid wallet session");
 const body=Buffer.from(JSON.stringify(s)).toString("base64url");
 return body+"."+mac(secret,body).toString("base64url");
}
export function verifyWalletSession(token:string|undefined,secret:string,now=Math.floor(Date.now()/1000)):WalletSession|null{
 if(typeof token!=="string"||token.length>3500||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(token))return null;
 const [body,sig]=token.split("."),provided=Buffer.from(sig,"base64url");
 if(provided.length!==32||provided.toString("base64url")!==sig||!timingSafeEqual(provided,mac(secret,body)))return null;
 try{const s=JSON.parse(Buffer.from(body,"base64url").toString("utf8"));return validSession(s,now)?s:null}catch{return null}
}
export function addWalletGrant(s:WalletSession,g:WalletGrant):WalletSession|null{
 if(!validGrant(g))return null;
 const grants=s.grants.filter(x=>x.id!==g.id);
 if(grants.length>=WALLET_SESSION_MAX)return null;
 return {exp:s.exp,grants:[...grants,g]};
}
export function selectWalletGrants<T extends {walletId:string;version:number;wallet:{customerPhone:string}}>(s:WalletSession,rows:T[]){
 const selected=s.grants.flatMap(g=>{const row=rows.find(r=>r.walletId===g.id&&r.version===g.version);return row?[row]:[]});
 const phone=selected[0]?.wallet.customerPhone;
 return selected.filter(r=>r.wallet.customerPhone===phone);
}
