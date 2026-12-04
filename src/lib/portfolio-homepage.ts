export const HOMEPAGE_WORK_LIMIT=6;
export const homepageVisibility={publishedAt:{not:null},hiddenFromHome:false} as const;
export const pinnedOrder=[{position:"asc"},{id:"asc"}] as const;
export const recentOrder=[{publishedAt:"desc"},{id:"asc"}] as const;
export function combineHomepageWork<T>(pinned:T[],recent:T[]):T[]{return [...pinned,...recent].slice(0,HOMEPAGE_WORK_LIMIT);}
