import {cache} from "react";
import {prisma} from "./prisma";
import {boundedPublicCache} from "./public-cache";
import {isHoursPackage} from "./types";

export type HomePricingCategory={id:string;key:string;label:string;labelEn:string;hours:number;price:number};
export function selectHomePricing(categories:{id:string;key:string;label:string;labelEn:string;tiers:{hours:number;price:number}[]}[]):HomePricingCategory[]{
  return categories.flatMap(({tiers,...category})=>{
    const tier=tiers.filter(t=>Number.isFinite(t.price)&&t.price>0&&t.hours>0&&!isHoursPackage(category.key,t.hours))
      .sort((a,b)=>a.price-b.price||a.hours-b.hours)[0];
    return tier?[{...category,hours:tier.hours,price:tier.price}]:[];
  }).slice(0,4);
}

// Public discovery prices only. The pricing page and booking wizard still load current prices.
export const getHomePricing=cache(boundedPublicCache(async()=>{
  const rows=await prisma.pricingCategory.findMany({
    where:{isActive:true},orderBy:{sortOrder:"asc"},
    select:{id:true,key:true,label:true,labelEn:true,tiers:{select:{hours:true,price:true}}}
  });
  return selectHomePricing(rows);
},"vock:home-pricing:v1"));
