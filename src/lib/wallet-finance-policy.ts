// Integer cents. Never refund more than funds actually received or unused credit.
export function walletRefundLimit(paidCents:number,netCents:number,totalHours:number,remainingHours:number){
 if(![paidCents,netCents,totalHours,remainingHours].every(Number.isSafeInteger)||paidCents<0||netCents<0||netCents>paidCents||totalHours<=0||remainingHours<0||remainingHours>totalHours)return 0;
 return Math.min(netCents,Math.floor(paidCents*remainingHours/totalHours));
}
export function walletCashTotals(bookingPayments:number,bookingRefunds:number,walletSales:number,walletRefunds:number){
 if(![bookingPayments,bookingRefunds,walletSales,walletRefunds].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error("Invalid payment totals");
 return {payments:bookingPayments+walletSales,refunds:bookingRefunds+walletRefunds,net:bookingPayments-bookingRefunds+walletSales-walletRefunds};
}
