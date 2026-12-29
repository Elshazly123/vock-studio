import Image from "next/image";
import "./bulbul-avatar.css";

/** One original, decorative identity for both public and authorised Bulbul surfaces. */
export default function BulbulAvatar({size=48,className=""}:{size?:number;className?:string}){
 return <span className={"bulbul-avatar "+className} style={{width:size,height:size}} aria-hidden="true">
  <Image src="/mascots/bulbul.webp" width={size} height={size} alt="" draggable={false} unoptimized />
 </span>
}
