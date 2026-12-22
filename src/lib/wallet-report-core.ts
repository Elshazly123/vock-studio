import type {Prisma} from "@prisma/client";
export async function readWalletReport(tx:Pick<Prisma.TransactionClient,"$queryRaw">,start:Date,end:Date,now:Date){
 const [stock,cash,movements,staff]=await Promise.all([
 tx.$queryRaw<{service:string;active:number;frozen:number;expired:number;closed:number;unclassified:number;activeHours:number;frozenHours:number;expiredHours:number;closedHours:number;usedHours:number;estimatedCents:number}[]>`
 SELECT w."serviceKey" service,
 count(*) FILTER(WHERE i.state='active' AND w."expiresAt">${now} AND w."remainingHours">0)::int active,
 count(*) FILTER(WHERE i.state='frozen')::int frozen,count(*) FILTER(WHERE i.state='closed')::int closed,
 count(*) FILTER(WHERE i.state='active' AND w."expiresAt"<=${now})::int expired,
 count(*) FILTER(WHERE i."walletId" IS NULL OR i.state NOT IN ('active','frozen','closed'))::int unclassified,
 coalesce(sum(w."remainingHours") FILTER(WHERE i.state='active' AND w."expiresAt">${now}),0)::int "activeHours",
 coalesce(sum(w."remainingHours") FILTER(WHERE i.state='frozen'),0)::int "frozenHours",
 coalesce(sum(w."remainingHours") FILTER(WHERE i.state='active' AND w."expiresAt"<=${now}),0)::int "expiredHours",
 coalesce(sum(w."remainingHours") FILTER(WHERE i.state='closed'),0)::int "closedHours",
 coalesce(sum(w."totalHours"-w."remainingHours"),0)::int "usedHours",
 coalesce(sum(floor(round(w."paidAmount"*100)::numeric*w."remainingHours"/nullif(w."totalHours",0))) FILTER(WHERE i.state='frozen' OR (i.state='active' AND w."expiresAt">${now})),0)::float8 "estimatedCents"
 FROM public."HoursWallet" w LEFT JOIN public."HoursWalletInfo" i ON i."walletId"=w.id GROUP BY 1 ORDER BY 1`,
 tx.$queryRaw<{service:string;method:string;sales:number;payments:number;refunds:number}[]>`
 SELECT w."serviceKey" service,p.method,count(*) FILTER(WHERE p.kind='payment')::int sales,
 coalesce(sum(p."amountCents") FILTER(WHERE p.kind='payment'),0)::float8 payments,
 coalesce(sum(p."amountCents") FILTER(WHERE p.kind='refund'),0)::float8 refunds
 FROM public."WalletPayment" p JOIN public."HoursWallet" w ON w.id=p."walletId" WHERE p."createdAt">=${start} AND p."createdAt"<${end} GROUP BY 1,2 ORDER BY 1,2`,
 tx.$queryRaw<{service:string;purchased:number;debited:number;restored:number}[]>`
 SELECT w."serviceKey" service,
 coalesce(sum(e.hours) FILTER(WHERE e.kind='purchase'),0)::int purchased,
 coalesce(sum(e.hours) FILTER(WHERE e.kind IN ('redeem','adjust_debit')),0)::int debited,
 coalesce(sum(e.hours) FILTER(WHERE e.kind IN ('restore','adjust_credit')),0)::int restored
 FROM public."HoursEntry" e JOIN public."HoursWallet" w ON w.id=e."walletId" WHERE e."createdAt">=${start} AND e."createdAt"<${end} GROUP BY 1 ORDER BY 1`,
 tx.$queryRaw<{actor:string;name:string;sales:number;payments:number;refunds:number}[]>`
 SELECT p."actorId" actor,coalesce(t.name,'موظف سابق / سجل قديم') name,count(*) FILTER(WHERE p.kind='payment')::int sales,
 coalesce(sum(p."amountCents") FILTER(WHERE p.kind='payment'),0)::float8 payments,
 coalesce(sum(p."amountCents") FILTER(WHERE p.kind='refund'),0)::float8 refunds
 FROM public."WalletPayment" p LEFT JOIN public."TeamMember" t ON t.id=p."actorId" WHERE p."createdAt">=${start} AND p."createdAt"<${end} GROUP BY 1,2 ORDER BY payments DESC,actor LIMIT 100`
 ]);
 return {stock,cash,movements,staff};
}
