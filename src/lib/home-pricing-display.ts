import {isHoursPackage} from "./types";

export type HomePricingCategory={id:string;key:string;label:string;labelEn:string;hours:number;price:number};
export function selectHomePricing(categories:{id:string;key:string;label:string;labelEn:string;tiers:{hours:number;price:number}[]}[]):HomePricingCategory[]{
  return categories.flatMap(({tiers,...category})=>{
    const tier=tiers.filter(t=>Number.isFinite(t.price)&&t.price>=0&&Number.isInteger(t.hours)&&t.hours>=1&&t.hours<=24&&!isHoursPackage(category.key,t.hours))
      .sort((a,b)=>a.price-b.price||a.hours-b.hours)[0];
    return tier?[{...category,hours:tier.hours,price:tier.price}]:[];
  }).slice(0,4);
}

