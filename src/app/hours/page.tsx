import type {Metadata} from "next";
import WalletPortal from "@/components/WalletPortal";
import {readWalletPortal} from "@/lib/wallet-portal";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"My hours | VOCK Studio",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function HoursPage(){
 const data=await readWalletPortal();
 return <section className="mx-auto max-w-3xl min-h-[70vh] px-4 py-12 sm:py-20"><WalletPortal initial={data}/></section>;
}
