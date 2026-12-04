import assert from "node:assert/strict";
import {test} from "node:test";
import {hoursRedemptionInput} from "../src/lib/hours-wallet";
const sample={walletId:"wallet-test",setId:"set-test",date:"2026-12-06",startTime:"16:00",hours:2};
test("wallet accepts actual HTML time values including 16:00",()=>{
 for(const startTime of ["00:00","09:30","16:00","23:59"])assert(hoursRedemptionInput.safeParse({...sample,startTime}).success);
 for(const startTime of ["24:00","16:60","4:00 PM","16:00:00",""])assert(!hoursRedemptionInput.safeParse({...sample,startTime}).success);
});
test("wallet rejects invalid dates and duration",()=>{
 assert(!hoursRedemptionInput.safeParse({...sample,date:"2026-02-30"}).success);
 for(const hours of [0,13,1.5])assert(!hoursRedemptionInput.safeParse({...sample,hours}).success);
});