const origin="https://vockstudio.com";
const checks=[{name:"homepage",url:origin+"/"},{name:"database-health",url:origin+"/api/health"}];

// These are synthetic GET probes, not customer operations. Do not log
// response bodies, headers, arbitrary URLs, IP addresses or error messages.
export async function probe(name,url,fetcher=fetch){
 try {
  const response=await fetcher(url,{method:"GET",redirect:"manual",signal:AbortSignal.timeout(12000),cache:"no-store"});
  if(response.status!==200){await response.body?.cancel();return {name,ok:false,reason:"http_"+response.status};}
  if(name==="database-health"){
   // The public health response is tiny; enforce a strict bound anyway.
   const reader=response.body?.getReader();
   if(!reader)return {name,ok:false,reason:"invalid_health"};
   let length=0;const chunks=[];
   try {
    while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>256)return {name,ok:false,reason:"invalid_health"};chunks.push(value);}
   }finally{await reader.cancel().catch(()=>{});}
   const payload=JSON.parse(Buffer.concat(chunks).toString("utf8"));
   if(payload?.status!=="ok")return {name,ok:false,reason:"unavailable"};
  }else{await response.body?.cancel();}
  return {name,ok:true,reason:"ok"};
 }catch{return {name,ok:false,reason:"connection_or_response"};}
}
export async function runWatch(fetcher=fetch,pause=()=>new Promise(resolve=>setTimeout(resolve,8000))){
 const first=await Promise.all(checks.map(c=>probe(c.name,c.url,fetcher)));
 if(first.every(r=>r.ok))return first;
 await pause();
 return Promise.all(checks.map((c,i)=>first[i].ok?first[i]:probe(c.name,c.url,fetcher)));
}
