export const HOMEPAGE_WORK_LIMIT=6;
export const homepageVisibility={publishedAt:{not:null},hiddenFromHome:false} as const;
export const pinnedOrder=[{position:"asc"},{id:"asc"}] as const;
export const recentOrder=[{publishedAt:"desc"},{id:"asc"}] as const;
export function combineHomepageWork<T>(pinned:T[],recent:T[]):T[]{return [...pinned,...recent].slice(0,HOMEPAGE_WORK_LIMIT);}

export const HOME_CORE_CATEGORIES=["podcast","reels","photography"] as const;
type HomeProject={id:string;category:{slug:string}};
// Pinned projects always retain their selection priority; use unfilled slots
// for one representative of each core category before filling from recent work.
export function combineHomepageShowcase<T extends HomeProject>(pinned:T[],recent:T[],categoryFallback:T[]):T[]{
 const selected:T[]=[];
 function add(project:T){if(selected.length<HOMEPAGE_WORK_LIMIT&&!selected.some(p=>p.id===project.id))selected.push(project);}
 pinned.forEach(add);
 for(const slug of HOME_CORE_CATEGORIES){
  if(selected.some(p=>p.category.slug===slug))continue;
  const project=recent.find(p=>p.category.slug===slug)??categoryFallback.find(p=>p.category.slug===slug);
  if(project)add(project);
 }
 recent.forEach(add);
 return selected;
}
export function missingHomeCategories<T extends HomeProject>(pinned:T[],recent:T[]){
 if(pinned.length>=HOMEPAGE_WORK_LIMIT)return [];
 return HOME_CORE_CATEGORIES.filter(slug=>![...pinned,...recent].some(p=>p.category.slug===slug));
}
