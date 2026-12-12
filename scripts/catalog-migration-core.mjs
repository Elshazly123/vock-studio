import {planImages,verifyBytes,replacements} from "./image-migration.mjs";

export function approvedOrigin(value){
  if(typeof value!=="string"||!/^https:\/\/[a-z0-9]{8,80}\.public\.blob\.vercel-storage\.com$/.test(value))
    throw Error("Exact approved public catalog origin required");
  return value;
}

// Adapters are injected so the entire write/verification order can be tested offline.
// Validate every image before the first upload. Never overwrite or delete objects.
export async function verifyCatalog(rows,budget,origin,adapter,{upload=false}={}){
  approvedOrigin(origin);
  const plan=planImages(rows,budget);
  if(plan.assets.length>200)throw Error("Catalog object budget exceeded");
  for(const asset of plan.assets)await adapter.decode(asset);
  const verified=new Set();
  for(const asset of plan.assets){
    const url=origin+"/"+asset.pathname;
    let remote=await adapter.read(asset,url);
    if(remote===null&&upload){
      try{await adapter.put(asset,url);}catch{
        // A concurrent identical write is acceptable only after exact verification.
      }
      remote=await adapter.read(asset,url);
    }
    if(remote===null)throw Error("Missing catalog object");
    verifyBytes(asset,remote.bytes,remote.contentType);
    verified.add(asset.pathname);
  }
  const changes=replacements(plan,verified,origin).filter(r=>r.original!==r.replacement);
  return {changes,assets:plan.assets.length,bytes:plan.totalBytes};
}

// Rollback can be generated even if storage is unavailable, but it can only restore
// rows whose entire current value still matches the deterministic migrated value.
export function rollbackCatalog(rows,budget,origin){
  approvedOrigin(origin);
  const plan=planImages(rows,budget);
  return replacements(plan,new Set(plan.assets.map(a=>a.pathname)),origin).filter(r=>r.original!==r.replacement);
}

export async function changeCatalog(changes,transaction,{rollback=false}={}){
  // transaction MUST provide atomic rollback for the callback.
  return transaction(async compareAndSwap=>{
    let changed=0;
    for(const row of changes){
      const before=rollback?row.replacement:row.original;
      const after=rollback?row.original:row.replacement;
      if(before===after)continue;
      if(await compareAndSwap(row,before,after)!==1)throw Error("Catalog changed; entire transaction refused");
      changed++;
    }
    return changed;
  });
}
