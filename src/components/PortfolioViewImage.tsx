"use client";
import type {ImgHTMLAttributes} from "react";
export default function PortfolioViewImage(props:ImgHTMLAttributes<HTMLImageElement>){
 return <img {...props} draggable={false} onContextMenu={e=>e.preventDefault()} onDragStart={e=>e.preventDefault()} />;
}
