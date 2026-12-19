/** Preview-only photo selection. Preserve real catalog photos; never insert invented media. */
export function heroLabPhotos(catalog:readonly string[],fallback:readonly string[]){
  const clean=(items:readonly string[])=>[...new Set(items.filter(Boolean))];
  const real=clean(catalog);
  return (real.length>=3?real:clean([...real,...fallback])).slice(0,7);
}
export const HERO_LAB_MODES=["depth","cinematic","layers","editorial"] as const;
export type HeroLabMode=typeof HERO_LAB_MODES[number];

// Lead the lab with the warm, fully furnished studio sets rather than empty product walls.
const preferredSets=["classic-library","green-podcast","beige-lounge","black-office","boho-corner","vintage-room","white-studio"];
export function heroLabCatalogPhotos(sets:readonly {slug:string;images:readonly string[]}[]){
 const rank=(slug:string)=>{const i=preferredSets.indexOf(slug);return i===-1?preferredSets.length:i};
 return [...sets].sort((a,b)=>rank(a.slug)-rank(b.slug)).map(set=>set.images[0]).filter(Boolean);
}
