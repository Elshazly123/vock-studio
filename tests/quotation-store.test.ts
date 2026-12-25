import {test} from "node:test";
import assert from "node:assert/strict";
import type {Quotation} from "@prisma/client";
import {sameQuoteSnapshot,type QuoteData} from "../src/lib/quotation-store";
import {calculateQuote,walletQuoteName} from "../src/lib/quotation-policy";
test("retries compare immutable quote terms, totals, expiry and line order",()=>{
 const lines=[{name:"Service",quantity:1,unitPrice:20000}];
 const data:QuoteData={template:"official",client:"QA",project:"QA",terms:"QA",expiresAt:new Date("2098-01-01"),walletServiceKey:null,walletHours:null,walletValidityDays:null,depositPercent:20,...calculateQuote(lines,5000,20),status:"sent",lines};
 const quote:Quotation={...data,id:"qa",reference:"VK-QA",token:"qa-token",createdBy:"qa",createdAt:new Date(),updatedAt:new Date(),viewedAt:null,acceptedAt:new Date(),status:"accepted",lines:[{unitPrice:20000,quantity:1,name:"Service"}],archivedAt:null};
 assert(sameQuoteSnapshot(quote,data));
 assert(!sameQuoteSnapshot(quote,{...data,terms:"Other"}));
 assert(!sameQuoteSnapshot(quote,{...data,lines:[{...lines[0],unitPrice:20001}]}));
 assert(!sameQuoteSnapshot({...quote,status:"cancelled"},data));
 assert(!sameQuoteSnapshot({...quote,archivedAt:new Date()},data));
 assert.equal(walletQuoteName({serviceKey:"reels",hours:25,validityDays:30}),"Reels – 25 shooting hours · 30 days validity from full payment");
});
