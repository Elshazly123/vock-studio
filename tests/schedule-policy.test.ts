import assert from "node:assert/strict";
import test from "node:test";
import {bookingRequestState,scheduleReason} from "../src/lib/booking-rules";
const open={today:false,tomorrow:false};
test("schedule gives the same capacity reasons for a session in any set",()=>{
 const existing=[{startTime:"10:30",tierHours:2}];
 assert.equal(scheduleReason("09:00",1,existing,open),"turnover");
 assert.equal(scheduleReason("10:00",1,existing,open),"booked");
 assert.equal(scheduleReason("12:00",1,existing,open),"booked");
 assert.equal(scheduleReason("13:00",1,existing,open),"turnover");
 assert.equal(scheduleReason("14:00",1,existing,open),"");
});
test("overnight occupancy and turnover span the date boundary",()=>{
 const overnight=[{startTime:"22:00",tierHours:3,dayOffset:-1}];
 assert.equal(scheduleReason("00:00",1,overnight,open),"booked");
 assert.equal(scheduleReason("01:00",1,overnight,open),"turnover");
 assert.equal(scheduleReason("02:00",1,overnight,open),"");
 assert.equal(scheduleReason("22:00",2,[],{today:false,tomorrow:true}),"");
 assert.equal(scheduleReason("22:00",3,[],{today:false,tomorrow:true}),"closed");
});
test("expired deposit and late proof are distinct; neither represents confirmed capacity",()=>{
 const now=new Date("2026-12-25T10:00:00Z"),recent=new Date("2026-12-25T09:00:00Z"),expired=new Date("2026-12-25T08:00:00Z");
 assert.equal(bookingRequestState("pending_deposit",recent,"2026-12-25","13:00",now),"deposit");
 assert.equal(bookingRequestState("pending_deposit",expired,"2026-12-25","13:00",now),"expired");
 assert.equal(bookingRequestState("pending_deposit",recent,"2026-12-25","12:00",now),"expired");
 assert.equal(bookingRequestState("pending_verification",expired,"2026-12-25","13:00",now),"review");
 assert.equal(bookingRequestState("pending_verification",expired,"2026-12-25","12:00",now),"overdue_review");
 assert.equal(bookingRequestState("confirmed",recent,"2026-12-25","12:00",now),null);
 assert.equal(bookingRequestState("cancelled",recent,"2026-12-25","12:00",now),null);
});
