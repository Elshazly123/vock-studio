import { memberError } from "../src/lib/team-validation";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";
import { signAccess, verifyAccess } from "../src/lib/auth";
import { activeBookings, bookingConflict, day, conflictsWithTurnover, overlaps, overlapsBlockedDay, isFutureBookingSlot } from "../src/lib/booking-rules";
import type { Prisma } from "@prisma/client";
import { csvCell } from "../src/lib/csv";
import { normalizeReceipt } from "../src/lib/receipt";

test("signed access enforces identity, purpose and expiration", () => {
  const previous = process.env.SESSION_SECRET;
  try {
    delete process.env.SESSION_SECRET;
    assert.throws(() => signAccess("admin", "test-user", 60), /SESSION_SECRET/);
    process.env.SESSION_SECRET = randomBytes(32).toString("hex");
    const token = signAccess("admin", "test-user", 60);
    assert.equal(verifyAccess("admin", token), "test-user");
    assert.equal(verifyAccess("booking", token), null);
    assert.equal(verifyAccess("admin", token + ".ignored"), null);
    assert.equal(verifyAccess("admin", signAccess("admin", "test-user", -1)), null);
    process.env.SESSION_SECRET = randomBytes(32).toString("hex");
    assert.equal(verifyAccess("admin", token), null);
  } finally {
    if (previous === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = previous;
  }
});

test("receipt validation decodes actual raster data and normalizes to JPEG", async () => {
  const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: "white" } }).png().toBuffer();
  const encoded = png.toString("base64");
  const proof = await normalizeReceipt("data:image/png;base64," + encoded);
  assert(proof);
  assert.equal((await sharp(proof).metadata()).format, "jpeg");
  assert.equal(await normalizeReceipt("data:image/jpeg;base64," + encoded), null);
  assert.equal(await normalizeReceipt("data:image/png;base64," + png.subarray(0, 20).toString("base64")), null);
  assert.equal(await normalizeReceipt("data:image/png;base64," + Buffer.alloc(524289).toString("base64")), null);
  const oversized = await sharp({ create: { width: 2100, height: 2100, channels: 3, background: "white" } }).png().toBuffer();
  assert.equal(await normalizeReceipt("data:image/png;base64," + oversized.toString("base64")), null);
});

test("CSV serializes formulas as text and escapes quotes", () => {
  for (const value of ["=1+1", "  +1", "\ttext", "\rtext", "\ntext", "@value", "－1", "\u200b=1"]) {
    assert(csvCell(value).startsWith("\"'"));
  }
  assert.equal(csvCell('A "name", studio'), '"A ""name"", studio"');
});

test("calendar validation and overlaps preserve adjacent and overnight slots", () => {
  assert(day.safeParse("2028-02-29").success);
  assert(!day.safeParse("2027-02-29").success);
  assert(overlaps("11:00", 2, { startTime: "10:00", tierHours: 2 }));
  assert(!overlaps("12:00", 2, { startTime: "10:00", tierHours: 2 }));
  assert(overlaps("22:00", 4, { startTime: "01:00", tierHours: 2, dayOffset: 1 }));
  assert(overlaps("01:00", 2, { startTime: "22:00", tierHours: 4, dayOffset: -1 }));
  assert(overlapsBlockedDay("22:00", 4, { today: false, tomorrow: true }));
  assert(!overlapsBlockedDay("22:00", 2, { today: false, tomorrow: true }));
});

test("studio-wide availability and conflict checks include other sets and reserve an hour between slots", async () => {
  const existing = { id: "booking-a", setId: "white", date: new Date("2027-01-02T00:00:00Z"), startTime: "12:00", tierHours: 2 };
  const queries: unknown[] = [];
  const tx = {
    booking: { findMany: async (args: { where: { setId?: string; id?: { not: string } } }) => {
      queries.push(args.where);
      return (!args.where.setId || args.where.setId === existing.setId) && args.where.id?.not !== existing.id ? [existing] : [];
    }},
    blockedSlot: { findMany: async () => [] },
  } as unknown as Prisma.TransactionClient;
  assert.equal((await activeBookings(tx, "2027-01-02")).length, 1);
  assert(await bookingConflict(tx, "green", "2027-01-02", "12:00", 1));
  assert(await bookingConflict(tx, "green", "2027-01-02", "11:00", 2));
  assert(await bookingConflict(tx, "green", "2027-01-02", "14:00", 1));
  assert(await bookingConflict(tx, "green", "2027-01-02", "11:00", 1));
  assert.equal(await bookingConflict(tx, "green", "2027-01-02", "15:00", 1), null);
  assert.equal(await bookingConflict(tx, "green", "2027-01-02", "14:00", 1, "legacy", true), null);
  assert(await bookingConflict(tx, "green", "2027-01-02", "13:00", 1, "legacy", true));
  assert.equal(await bookingConflict(tx, "white", "2027-01-02", "12:00", 2, existing.id), null);
  for (const where of queries) {
    assert(!Object.prototype.hasOwnProperty.call(where, "setId"));
    assert.equal((where as {status:string}).status, "confirmed");
  }
});

test("customer slots must start in the future in Cairo",()=>{
 const now=new Date("2026-12-04T10:30:00Z");
 assert(!isFutureBookingSlot("2026-12-04","12:00",now));
 assert(isFutureBookingSlot("2026-12-04","13:00",now));
 assert(!isFutureBookingSlot("2026-12-03","22:00",now));
 assert(isFutureBookingSlot("2026-12-05","10:00",now));
});

test("confirmed turnover is symmetric and crosses midnight",()=>{
 const other={startTime:"18:00",tierHours:1};
 assert(conflictsWithTurnover("19:00",1,other));
 assert(conflictsWithTurnover("19:59",1,other));
 assert(!conflictsWithTurnover("20:00",1,other));
 assert(!conflictsWithTurnover("16:00",1,other));
 assert(conflictsWithTurnover("17:00",1,other));
 assert(conflictsWithTurnover("00:00",1,{startTime:"23:00",tierHours:1,dayOffset:-1}));
 assert(!conflictsWithTurnover("01:00",1,{startTime:"23:00",tierHours:1,dayOffset:-1}));
 assert(conflictsWithTurnover("23:30",24,{startTime:"00:00",tierHours:1,dayOffset:2}));
});

test("only first confirmation closes the slot and turnover across sets",async()=>{
 const row={startTime:"18:00",tierHours:1,date:new Date("2027-01-02T00:00:00Z"),status:"pending_deposit"};
 const tx={blockedSlot:{findMany:async()=>[]},booking:{findMany:async({where}:{where:{status:string}})=>where.status===row.status?[row]:[]}} as unknown as Prisma.TransactionClient;
 const check=(time:string)=>bookingConflict(tx,"another-set","2027-01-02",time,1,"other-request");
 for(const status of ["pending_deposit","pending_verification","confirmed","cancelled"]){
   row.status=status;
   assert.equal(Boolean(await check("18:00")),status==="confirmed");
   assert.equal(Boolean(await check("19:00")),status==="confirmed");
   assert.equal(await check("20:00"),null);
 }
});

test("team member validation uses the password byte limit and rejects blank fields",()=>{
 const input={name:"مدير",username:"manager",password:"a".repeat(12)};
 assert.equal(memberError(input),"");
 assert(memberError({...input,password:"a".repeat(11)}));
 assert(memberError({...input,password:"ع".repeat(37)}));
 assert.equal(memberError({...input,password:"ع".repeat(36)}),"");
 assert(memberError({...input,username:"  "}));
 assert(memberError({...input,name:"  "}));
});
