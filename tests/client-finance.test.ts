import {test} from "node:test";
import assert from "node:assert/strict";
import {clientBookingAmounts} from "../src/lib/client-finance";
test("only confirmed non-archived bookings have a receivable",()=>{
 const entries=[{kind:"payment",amountCents:20000},{kind:"refund",amountCents:5000}];
 assert.deepEqual(clientBookingAmounts("confirmed",null,600,entries),{paid:150,due:450,overpaid:0});
 for(const status of ["cancelled","pending_deposit","pending_verification"])assert.deepEqual(clientBookingAmounts(status,null,600,entries),{paid:150,due:0,overpaid:0});
 assert.deepEqual(clientBookingAmounts("confirmed",new Date(),600,entries),{paid:150,due:0,overpaid:0});
 assert.equal(clientBookingAmounts("confirmed",null,100,entries).overpaid,50);
});
