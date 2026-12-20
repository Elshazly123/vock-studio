import test from "node:test";
import assert from "node:assert/strict";
import {generateWalletCode,normalizeWalletCode,normalizeWalletPhone,walletCodeDigest,validCustomPackage,walletState,expiryFromDays,allowedProductionHours,productionPackageId} from "../src/lib/wallet-policy";
test("wallet code is random and normalized, not a wallet identifier",()=>{
 const a=generateWalletCode(),b=generateWalletCode();assert.notEqual(a,b);assert.equal(normalizeWalletCode(a.toLowerCase()),a);assert.equal(normalizeWalletCode("1234"),null);assert.equal(walletCodeDigest(a).length,64);assert.notEqual(walletCodeDigest(a),walletCodeDigest(b));
});
test("internal custom package validation",()=>{assert.equal(validCustomPackage(15,2500),true);for(const [h,p] of [[0,10],[1,0],[1001,200],[1,1.001],[2,Infinity],[2.5,200]])assert.equal(validCustomPackage(h,p),false);});
test("wallet expiry follows actual time and excludes exhausted wallets",()=>{const now=new Date("2026-12-20T00:00:00Z");assert.equal(walletState(1,now,now),"expired");assert.equal(walletState(0,new Date("2027-01-01"),now),"empty");assert.equal(walletState(3,new Date("2026-12-25"),now),"expiring");assert.equal(walletState(3,new Date("2027-01-01"),now),"active");});


test("production packages admit only 10, 15 and 20 hours",()=>{for(const h of [10,15,20])assert.equal(allowedProductionHours(h),true);for(const h of [1,5,12,25,40,60])assert.equal(allowedProductionHours(h),false);assert.notEqual(productionPackageId("reels",10),productionPackageId("podcast",10));});
test("package validity is based on Cairo calendar days",()=>{assert.equal(expiryFromDays("2026-12-20",30),"2027-01-19");assert.equal(expiryFromDays("2028-02-28",1),"2028-02-29");assert.equal(expiryFromDays("2026-02-30",15),"");assert.equal(expiryFromDays("2026-12-20",0),"");});

test("wallet login accepts a complete copied message, case and formatting without truncating",()=>{
 const code="VK-1234567890ABCDEF1234567890ABCDEF";
 assert.equal(normalizeWalletCode("VOCK Studio — رصيد ساعاتك\nhttps://example.invalid/hours\nكود الباقة: "+code+"\nاستخدم رقم موبايلك المسجل."),code);
 assert.equal(normalizeWalletCode("  \u200f"+code.toLowerCase()+"\u200e "),code);
 assert.equal(normalizeWalletCode(code.slice(3)),code);
 assert.equal(normalizeWalletCode(code+"A"),null);
 assert.equal(normalizeWalletCode(code.slice(0,-1)),null);
 assert.equal(normalizeWalletCode(code+" "+generateWalletCode()),null);
});
test("wallet mobile formats normalize to the original Egyptian local number",()=>{
 const canonical="01012345678";
 for(const v of [canonical,"+20 101 234 5678","00201012345678","201012345678","١٠١٢٣٤٥٦٧٨","۰۱۰۱۲۳۴۵۶۷۸","(010) 1234-5678"])assert.equal(normalizeWalletPhone(v),canonical);
 for(const v of ["0101234567","+1234567890","01012345678x","010123456789"])assert.equal(normalizeWalletPhone(v),null);
});
