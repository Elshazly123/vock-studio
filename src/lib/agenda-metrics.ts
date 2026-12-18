export function nextDay(date:string,days:number){
 return new Date(Date.parse(date+"T00:00:00Z")+days*86400000).toISOString().slice(0,10);
}
export function sessionMetrics(rows:{status:string;price:number;tierHours:number;due:number;net:number;category:{label:string};set:{name:string}}[]){
 const list=rows.filter(r=>r.status==="confirmed");
 function best(resolve:(row:typeof list[number])=>string){
  const counts=new Map<string,number>();
  for(const row of list){const key=resolve(row);counts.set(key,(counts.get(key)??0)+1)}
  return [...counts.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]??"—";
 }
 return {location:best(b=>b.set.name),service:best(b=>b.category.label),hours:list.reduce((n,b)=>n+b.tierHours,0),count:list.length};
}
