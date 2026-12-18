/** Preview-only photo selection. Preserve real catalog photos; never insert invented media. */
export function heroLabPhotos(catalog:readonly string[],fallback:readonly string[]){
  const clean=(items:readonly string[])=>[...new Set(items.filter(Boolean))];
  const real=clean(catalog);
  return (real.length>=3?real:clean([...real,...fallback])).slice(0,4);
}
export const HERO_LAB_MODES=["cinematic","layers","editorial"] as const;
export type HeroLabMode=typeof HERO_LAB_MODES[number];
