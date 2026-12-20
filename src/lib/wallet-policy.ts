import {createHash,randomBytes} from "node:crypto";
export const CODE_TTL_SECONDS=30*60;
export function generateWalletCode(){return "VK-"+randomBytes(16).toString("hex").toUpperCase();}
export function normalizeWalletCode(input:unknown){
 if(typeof input!=="string")return null;
 const v=input.trim().toUpperCase();return /^VK-[0-9A-F]{32}$/.test(v)?v:null;
}
export function walletCodeDigest(code:string){return createHash("sha256").update("vock-wallet-v1:"+code).digest("hex");}
export function validCustomPackage(hours:number,price:number){return Number.isInteger(hours)&&hours>=1&&hours<=1000&&Number.isFinite(price)&&price>0&&price<=1_000_000&&Math.abs(Math.round(price*100)-price*100)<0.000001;}
export {walletState,expiryFromDays,allowedProductionHours,productionPackageId} from "./wallet-display";

