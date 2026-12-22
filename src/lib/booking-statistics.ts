import type {Prisma} from "@prisma/client";

export type BookingStatistics={
 confirmedCount:number;confirmedValue:number;confirmedDiscounts:number;
 pendingDeposit:number;pendingVerification:number;cancelledCount:number;archivedCount:number;
 topSetName:string;topSetCount:number;topCategoryName:string;topCategoryCount:number;
};
type BookingCash={confirmedReceived:number;confirmedRefunded:number;confirmedNet:number;pendingNet:number;cancelledNet:number;allNet:number};
// Live operational totals; prices of cancelled/archived bookings are never counted.
// Cash is a separate immutable movement ledger, including any money genuinely retained on cancellation.
export async function readBookingStatistics(tx:Pick<Prisma.TransactionClient,"$queryRaw">,includeCash:boolean){
 const [stats]=await tx.$queryRaw<BookingStatistics[]>`
 WITH active AS (SELECT "setId","categoryId",price,"discountAmount" FROM public."Booking" WHERE status='confirmed' AND "archivedAt" IS NULL),
 totals AS (
  SELECT count(*)::int "confirmedCount",coalesce(sum(price),0)::float8 "confirmedValue",coalesce(sum("discountAmount"),0)::float8 "confirmedDiscounts" FROM active
 ), queue AS (
  SELECT count(*) FILTER(WHERE status='pending_deposit')::int "pendingDeposit",
  count(*) FILTER(WHERE status='pending_verification')::int "pendingVerification",
  count(*) FILTER(WHERE status='cancelled' AND "archivedAt" IS NULL)::int "cancelledCount",
  count(*) FILTER(WHERE status='cancelled' AND "archivedAt" IS NOT NULL)::int "archivedCount" FROM public."Booking"
 ), top_set AS (
  SELECT s.name,count(*)::int n FROM active a JOIN public."Set" s ON s.id=a."setId" GROUP BY s.id,s.name ORDER BY n DESC,s.name,s.id LIMIT 1
 ), top_category AS (
  SELECT c.label,count(*)::int n FROM active a JOIN public."PricingCategory" c ON c.id=a."categoryId" GROUP BY c.id,c.label ORDER BY n DESC,c.label,c.id LIMIT 1
 )
 SELECT totals.*,queue.*,coalesce(s.name,'—') "topSetName",coalesce(s.n,0) "topSetCount",coalesce(c.label,'—') "topCategoryName",coalesce(c.n,0) "topCategoryCount"
 FROM totals CROSS JOIN queue LEFT JOIN top_set s ON true LEFT JOIN top_category c ON true`;
 const cash=includeCash?(await tx.$queryRaw<BookingCash[]>`
 WITH movements AS (SELECT b.status,p.kind,p."amountCents",
  CASE p.kind WHEN 'payment' THEN p."amountCents" WHEN 'refund' THEN -p."amountCents" ELSE 0 END net
  FROM public."BookingPayment" p JOIN public."Booking" b ON b.id=p."bookingId")
 SELECT coalesce(sum("amountCents") FILTER(WHERE status='confirmed' AND kind='payment'),0)::float8/100 "confirmedReceived",
 coalesce(sum("amountCents") FILTER(WHERE status='confirmed' AND kind='refund'),0)::float8/100 "confirmedRefunded",
 coalesce(sum(net) FILTER(WHERE status='confirmed'),0)::float8/100 "confirmedNet",
 coalesce(sum(net) FILTER(WHERE status IN ('pending_deposit','pending_verification')),0)::float8/100 "pendingNet",
 coalesce(sum(net) FILTER(WHERE status='cancelled'),0)::float8/100 "cancelledNet",coalesce(sum(net),0)::float8/100 "allNet"
 FROM movements`)[0]:null;
 return {...stats,cash};
}
