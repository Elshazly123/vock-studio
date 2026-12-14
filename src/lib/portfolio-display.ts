// Public presentation only. Preserve the stored aspect ratio and category identity.
export function groupPortfolio<T extends {category:{id:string;slug:string};orientation:string}>(projects:readonly T[]){
 const groups=new Map<string,{category:T["category"];projects:T[]}>();
 for(const project of projects){
  const entry=groups.get(project.category.id);
  if(entry)entry.projects.push(project);
  else groups.set(project.category.id,{category:project.category,projects:[project]});
 }
 return [...groups.values()];
}
export function splitPortfolioFormat<T extends {orientation:string}>(projects:readonly T[]){
 return {wide:projects.filter(p=>p.orientation!=="portrait"),vertical:projects.filter(p=>p.orientation==="portrait")};
}
export function projectFormat(project:{orientation:string;assets:readonly {kind:string}[];videoUrl:string|null}){
 const video=project.assets.some(a=>a.kind==="video")||!!project.videoUrl;
 return {video,portrait:project.orientation==="portrait",photos:project.assets.filter(a=>a.kind==="image").length};
}

const collectionPriority=["podcast","reels","photography","commercial"];
export function orderedCollections<T extends {slug:string;position:number}>(categories:readonly T[]){
 const rank=(slug:string)=>{const i=collectionPriority.indexOf(slug);return i<0?collectionPriority.length:i;};
 return [...categories].sort((a,b)=>rank(a.slug)-rank(b.slug)||a.position-b.position||a.slug.localeCompare(b.slug));
}
// Overview is deliberately bounded, while the selected category shows its full collection.
// Do not mix horizontal and vertical previews or force a crop of the source.
export function collectionPreview<T extends {orientation:string}>(projects:readonly T[],slug:string,all:boolean){
 const {wide,vertical}=splitPortfolioFormat(projects);
 return all?{wide,vertical}:{wide:wide.slice(0,slug==="photography"?3:2),vertical:vertical.slice(0,slug==="photography"?3:4)};
}
