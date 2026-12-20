"use server";
import {prisma} from "./prisma";
import {getCurrentUser} from "./session";
import {observed} from "./incidents";
import {readWalletAudit} from "./wallet-audit-core";
import {readWalletReport} from "./wallet-report-core";
import {fromZonedTime} from "date-fns-tz";
import {reportWindow,REPORT_PERIODS,type ReportPeriod} from "./admin-insights";
import {studioToday} from "./booking-rules";
export async function loadWalletControlReport(input:unknown){
 const u=await getCurrentUser();if(!u?.isOwner||!u.canBookings)throw Error("Forbidden");
 if(!REPORT_PERIODS.includes(input as ReportPeriod))throw Error("Invalid period");
 const window=reportWindow(studioToday(),input as ReportPeriod),start=fromZonedTime(window.start+"T00:00:00","Africa/Cairo"),end=fromZonedTime(window.end+"T00:00:00","Africa/Cairo"),now=new Date();
 return observed("wallet.report",()=>prisma.$transaction(async tx=>{
  const report=await readWalletReport(tx,start,end,now),audit=await readWalletAudit(tx);
  return {...report,audit,window,at:now.toISOString()};
 },{isolationLevel:"RepeatableRead",timeout:15000}));
}
