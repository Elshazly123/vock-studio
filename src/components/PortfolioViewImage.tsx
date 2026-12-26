"use client";
import {useState, type ImgHTMLAttributes} from "react";
type Props=ImgHTMLAttributes<HTMLImageElement>&{fallback?:React.ReactNode};
export default function PortfolioViewImage({fallback, ...props}:Props){
 const [failed,setFailed]=useState(false);
 if(failed&&fallback)return <>{fallback}</>;
 return <img {...props} draggable={false} onContextMenu={e=>e.preventDefault()} onDragStart={e=>e.preventDefault()} onError={e=>{setFailed(true);props.onError?.(e);}} />;
}
