import type {Prisma} from "@prisma/client";

export type WalletAuditRow={issue:string;count:number;ids:string[]};
// Read-only. Aggregate each ledger before joining it to other ledgers to avoid multiplying rows.
export async function readWalletAudit(tx:Pick<Prisma.TransactionClient,"$queryRaw">,walletId:string|null=null){
 return tx.$queryRaw<WalletAuditRow[]>`
 WITH w AS (SELECT * FROM public."HoursWallet" WHERE (${walletId}::text IS NULL OR id=${walletId})),
 entries AS (
  SELECT e."walletId",count(*) FILTER(WHERE e.kind='purchase') purchases,
   coalesce(sum(e.hours) FILTER(WHERE e.kind='purchase'),0) bought,
   coalesce(sum(CASE e.kind WHEN 'purchase' THEN e.hours WHEN 'redeem' THEN -e.hours WHEN 'restore' THEN e.hours WHEN 'adjust_debit' THEN -e.hours WHEN 'adjust_credit' THEN e.hours ELSE 0 END),0) balance,
   count(*) FILTER(WHERE e.hours<=0 OR e.kind NOT IN ('purchase','redeem','restore','adjust_debit','adjust_credit') OR (e.kind='purchase' AND e."bookingId" IS NOT NULL) OR (e.kind IN ('redeem','restore','adjust_debit','adjust_credit') AND e."bookingId" IS NULL)) bad
  FROM public."HoursEntry" e JOIN w ON w.id=e."walletId" GROUP BY e."walletId"
 ), movements AS (
  SELECT e."walletId",e."bookingId",count(*) FILTER(WHERE e.kind='redeem') redeems,
   count(*) FILTER(WHERE e.kind='restore') restores,
   sum(CASE e.kind WHEN 'redeem' THEN e.hours WHEN 'restore' THEN -e.hours WHEN 'adjust_debit' THEN e.hours WHEN 'adjust_credit' THEN -e.hours ELSE 0 END) net
  FROM public."HoursEntry" e JOIN w ON w.id=e."walletId" WHERE e."bookingId" IS NOT NULL GROUP BY e."walletId",e."bookingId"
 ), cash AS (
  SELECT p."walletId",count(*) FILTER(WHERE p.kind='payment') sales,
   coalesce(sum(p."amountCents") FILTER(WHERE p.kind='payment'),0) paid,
   coalesce(sum(p."amountCents") FILTER(WHERE p.kind='refund'),0) refunded,
   count(*) FILTER(WHERE p.kind NOT IN ('payment','refund') OR p."amountCents"<=0) bad
  FROM public."WalletPayment" p JOIN w ON w.id=p."walletId" GROUP BY p."walletId"
 ), issues AS (
  SELECT w.id,'account' issue FROM w LEFT JOIN public."HoursWalletInfo" i ON i."walletId"=w.id
   WHERE i."walletId" IS NULL OR w."totalHours"<=0 OR w."remainingHours"<0 OR w."remainingHours">w."totalHours" OR w."serviceKey" NOT IN ('location','reels','podcast') OR i.state NOT IN ('active','frozen','closed') OR (i.state='frozen') IS DISTINCT FROM (i."frozenAt" IS NOT NULL)
  UNION ALL
  SELECT w.id,'ledger' FROM w LEFT JOIN entries e ON e."walletId"=w.id
   WHERE coalesce(e.purchases,0)<>1 OR coalesce(e.bought,0)<>w."totalHours" OR coalesce(e.balance,0)<>w."remainingHours" OR coalesce(e.bad,0)>0
  UNION ALL
  SELECT DISTINCT w.id,'booking' FROM w JOIN movements m ON m."walletId"=w.id LEFT JOIN public."Booking" b ON b.id=m."bookingId" LEFT JOIN public."PricingCategory" c ON c.id=b."categoryId"
   WHERE b.id IS NULL OR m.redeems<>1 OR m.restores>1 OR c.key IS DISTINCT FROM w."serviceKey" OR b.price<>0 OR b."depositAmount"<>0 OR b."customerPhone" IS DISTINCT FROM w."customerPhone" OR
    (b.status='confirmed' AND (m.restores<>0 OR m.net<>b."tierHours")) OR
    (b.status='cancelled' AND ((m.restores=1 AND m.net<>0) OR (m.restores=0 AND m.net<>b."tierHours"))) OR b.status NOT IN ('confirmed','cancelled')
  UNION ALL
  SELECT w.id,'money' FROM w LEFT JOIN cash p ON p."walletId"=w.id LEFT JOIN public."HoursWalletInfo" i ON i."walletId"=w.id
   WHERE coalesce(p.sales,0)<>1 OR coalesce(p.paid,0)<>round(w."paidAmount"*100) OR coalesce(p.bad,0)>0 OR coalesce(p.refunded,0)>coalesce(p.paid,0) OR
    (coalesce(p.refunded,0)>0 AND (i.state IS DISTINCT FROM 'closed' OR coalesce(p.refunded,0)>floor(round(w."paidAmount"*100)::numeric*w."remainingHours"/nullif(w."totalHours",0))))
  UNION ALL
  SELECT w.id,'quote' FROM w JOIN public."HoursWalletInfo" i ON i."walletId"=w.id LEFT JOIN public."Quotation" q ON q.id=i."quoteId" LEFT JOIN public."StudioQuote" s ON s.quote=i."quoteId"
   WHERE i."quoteId" IS NOT NULL AND (q.id IS NULL OR q.status<>'accepted' OR q."walletServiceKey" IS DISTINCT FROM w."serviceKey" OR q."walletHours" IS DISTINCT FROM w."totalHours" OR q.total<>round(w."paidAmount"*100) OR s.quote IS NOT NULL)
  UNION ALL
  SELECT w.id,'renewal' FROM w JOIN public."HoursWalletInfo" i ON i."walletId"=w.id LEFT JOIN public."HoursWallet" old ON old.id=i."renewedFromId"
   WHERE i."renewedFromId" IS NOT NULL AND (old.id IS NULL OR old.id=w.id OR old."customerPhone" IS DISTINCT FROM w."customerPhone" OR old."customerEmail" IS DISTINCT FROM w."customerEmail" OR old."serviceKey" IS DISTINCT FROM w."serviceKey" OR old."createdAt">w."createdAt")
  UNION ALL
  SELECT w.id,'credential' FROM w JOIN public."HoursWalletInfo" i ON i."walletId"=w.id
   WHERE i.version<0 OR (i.version>0) IS DISTINCT FROM (i."codeHash" IS NOT NULL)
 ), ranked AS (SELECT issue,id,row_number() OVER(PARTITION BY issue ORDER BY id) rn FROM issues)
 SELECT issue,count(*)::int count,array_agg(id ORDER BY id) FILTER(WHERE rn<=20) ids FROM ranked GROUP BY issue ORDER BY issue`;
}
