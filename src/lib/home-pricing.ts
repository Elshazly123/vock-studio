import {cache} from "react";
import {prisma} from "./prisma";
import {boundedPublicCache} from "./public-cache";
import {PUBLIC_HOME_PRICING_TAG} from "./public-cache-policy";
import {selectHomePricing} from "./home-pricing-display";
export type {HomePricingCategory} from "./home-pricing-display";
export {selectHomePricing} from "./home-pricing-display";

// Public discovery prices only. The pricing page and booking wizard still load current prices.
export const getHomePricing=cache(boundedPublicCache(async()=>{
  const rows=await prisma.pricingCategory.findMany({
    where:{isActive:true},orderBy:{sortOrder:"asc"},
    select:{id:true,key:true,label:true,labelEn:true,tiers:{select:{hours:true,price:true}}}
  });
  return selectHomePricing(rows);
},PUBLIC_HOME_PRICING_TAG));
