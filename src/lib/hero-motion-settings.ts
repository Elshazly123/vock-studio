import { z } from "zod";
import { HERO_LAB_MODES } from "./hero-lab";
export const HERO_MOTION_ID="hero-motion-v1";
export const heroMotionSchema=z.object({
 mode:z.enum(HERO_LAB_MODES),
 autoplay:z.boolean(),
 speed:z.number().min(.5).max(1.5),
 depth:z.number().min(.75).max(1.25),
 lighting:z.boolean(),
 interactive:z.boolean(),
 intro:z.boolean(),
 source:z.enum(["catalog","custom"]),
 background:z.enum(["ambient","architectural","minimal"]).default("ambient"),
 backgroundIntensity:z.number().min(.15).max(1).default(.65),
 backgroundMotion:z.boolean().default(true)
}).strict();
export type HeroMotionSettings=z.infer<typeof heroMotionSchema>;
export const DEFAULT_HERO_MOTION:HeroMotionSettings={mode:"depth",autoplay:true,speed:.85,depth:1,lighting:true,interactive:true,intro:true,source:"catalog",background:"ambient",backgroundIntensity:.65,backgroundMotion:true};
export function decodeHeroMotion(value:string|null|undefined):HeroMotionSettings|null{
 try{const parsed=heroMotionSchema.safeParse(JSON.parse(value??"null"));return parsed.success?parsed.data:null;}catch{return null;}
}
export function selectHeroMedia(settings:HeroMotionSettings,catalog:readonly string[],custom:readonly string[]){
 const unique=(items:readonly string[])=>[...new Set(items.filter(Boolean))];
 const ordered=settings.source==="custom"?[...custom,...catalog]:[...catalog,...custom];
 return unique(ordered).slice(0,7);
}
