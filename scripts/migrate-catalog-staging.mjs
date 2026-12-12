// Operator-only STAGING migration. No production target or credentials accepted.
// Never run as part of a build, deployment or automated cloud job.
import {open} from "node:fs/promises";
import {constants} from "node:fs";
import {verifyCatalog,rollbackCatalog,changeCatalog,approvedOrigin} from "./catalog-migration-core.mjs";

const stagingHost="ep-gentle-pond-betbuasj.c-9.us-east-2.aws.neon.tech";
const branch="br-super-snow-beoo3eg7";
const dbname="vock_staging",role="vock_staging_runtime";
const env=process.env;
const MAX=10*1024*1024;
function requireBudget(){
  if(env.VERCEL||env.CI||env.GITHUB_ACTIONS||env.VOCK_CATALOG_MIGRATION_APPROVED!=="YES")throw Error("Explicit operator approval only");
  const bytes=Number(env.VOCK_CATALOG_MIGRATION_MAX_BYTES);
  if(!Number.isSafeInteger(bytes)||bytes<1||bytes>MAX)throw Error("Bounded transfer budget required");
  return bytes;
}
function dbUrl(){
  const u=new URL(env.VOCK_CATALOG_STAGING_DATABASE_URL??"");
  const hosts=[stagingHost,stagingHost.replace(".c-9","-pooler.c-9")];
  if(!["postgresql:","postgres:"].includes(u.protocol)||!hosts.includes(u.hostname)||u.port&&u.port!=="5432"||
     u.pathname!=="/"+dbname||u.username!==role||!u.password||u.hash||u.searchParams.get("sslmode")!=="require"||
     u.searchParams.get("sslaccept")!=="strict"||[...u.searchParams.keys()].some(k=>!["sslmode","sslaccept","connection_limit","connect_timeout","pool_timeout","pgbouncer"].includes(k)||u.searchParams.getAll(k).length!==1))throw Error("Wrong staging database URL");
  return u.href;
}
async function withDb(work){
  const {PrismaClient}=await import("@prisma/client");
  const db=new PrismaClient({datasources:{db:{url:dbUrl()}}});
  try{return await db.$transaction(async tx=>{
    const [i]=await tx.$queryRaw`SELECT current_database() AS db,current_user AS role,session_user AS login,current_setting('neon.branch_id',true) AS branch,coalesce((SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),false) AS tls,(SELECT rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls FROM pg_roles WHERE rolname=current_user) AS privileged`;
    if(!i||i.db!==dbname||i.role!==role||i.login!==role||i.branch!==branch||!i.tls||i.privileged)throw Error("Wrong staging database identity");
    return work(tx);
  },{isolationLevel:"Serializable",timeout:30000,maxWait:5000});}finally{await db.$disconnect();}
}
async function loadInput(path,limit){
  const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{const s=await f.stat();if(!s.isFile()||s.size>limit)throw Error("Input budget exceeded");
    const b=Buffer.alloc(s.size+1);let n=0;while(n<b.length){const r=await f.read(b,n,b.length-n,null);if(!r.bytesRead)break;n+=r.bytesRead;}
    if(n!==s.size)throw Error("Input changed during read");
    return JSON.parse(b.subarray(0,n).toString("utf8"));
  }finally{await f.close();}
}
async function savePrivate(path,value){
  const f=await open(path,"wx",0o600);
  try{await f.writeFile(JSON.stringify(value));await f.sync();}finally{await f.close();}
}
async function adapters(origin,upload){
  const sharp=(await import("sharp")).default;
  let put;
  if(upload){
    if(env.VOCK_CATALOG_PUBLIC_CONTENT_APPROVED!=="YES")throw Error("Explicit public content approval required");
    const token=env.VOCK_CATALOG_STAGING_BLOB_TOKEN;
    const match=/^vercel_blob_rw_([A-Za-z0-9]+)_[A-Za-z0-9_-]+$/.exec(token??"");
    if(!match||match[1].toLowerCase()!==new URL(origin).hostname.split(".")[0]||token===env.BLOB_READ_WRITE_TOKEN)throw Error("Dedicated staging catalog token required");
    put=(await import("@vercel/blob")).put;
  }
  return {
    async decode(a){
      const image=sharp(a.data,{limitInputPixels:16000000,failOn:"warning"});
      const m=await image.metadata();
      if("image/"+m.format!==a.mime||(m.pages??1)!==1)throw Error("Invalid or animated catalog image");
      await image.resize(1,1).raw().toBuffer();
    },
    async read(a,url){
      const r=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
      if(r.status===404){await r.body?.cancel();return null;}
      if(!r.ok||!r.body){await r.body?.cancel();throw Error("Catalog verification unavailable");}
      const reader=r.body.getReader(),chunks=[];let n=0;
      try{while(true){const x=await reader.read();if(x.done)break;n+=x.value.length;if(n>a.bytes)throw Error("Oversize remote object");chunks.push(Buffer.from(x.value));}
        return {bytes:Buffer.concat(chunks),contentType:r.headers.get("content-type")};
      }finally{await reader.cancel().catch(()=>{});}
    },
    async put(a,url){
      const r=await put(a.pathname,a.data,{access:"public",token:env.VOCK_CATALOG_STAGING_BLOB_TOKEN,contentType:a.mime,addRandomSuffix:false,allowOverwrite:false,cacheControlMaxAge:86400});
      if(r.url!==url||r.pathname!==a.pathname)throw Error("Unexpected destination");
    }
  };
}
async function main(){
  const [mode,input,output]=process.argv.slice(2);
  const budget=requireBudget();
  if(mode==="--export"&&input&&!output){
    // Export only currently public catalog fields, not payment proofs or bookings.
    // Bound the entire returned payload before transferring it out of Neon.
    const rows=await withDb(async tx=>{
      const [size]=await tx.$queryRaw`SELECT count(*) AS rows,coalesce(sum(octet_length(value)),0) AS bytes FROM (SELECT images AS value FROM public."Set" WHERE "isActive"=true UNION ALL SELECT "heroImages" FROM public."SiteSettings" WHERE id='main') t`;
      if(Number(size.rows)>200||Number(size.bytes)>budget*2)throw Error("Catalog export budget exceeded");
      const sets=await tx.set.findMany({where:{isActive:true},select:{id:true,images:true},orderBy:{id:"asc"}});
      const settings=await tx.siteSettings.findUnique({where:{id:"main"},select:{id:true,heroImages:true}});
      return [...sets.map(s=>({id:s.id,field:"Set.images",original:s.images})),...(settings?[{id:settings.id,field:"SiteSettings.heroImages",original:settings.heroImages}]:[])];
    });
    await savePrivate(input,rows);console.log(JSON.stringify({exportedFields:rows.length}));return;
  }
  if(!["--verify","--copy","--apply","--rollback"].includes(mode)||!input||!output||input===output)throw Error("Invalid command");
  const origin=approvedOrigin(env.VOCK_CATALOG_STAGING_ORIGIN);
  const other=approvedOrigin(env.VOCK_CATALOG_PRODUCTION_ORIGIN);
  if(origin===other)throw Error("Staging and production catalog origins must differ");
  const rows=await loadInput(input,budget*3+1024*1024);
  const result=mode==="--rollback"?{changes:rollbackCatalog(rows,budget,origin)}:await verifyCatalog(rows,budget,origin,await adapters(origin,mode==="--copy"),{upload:mode==="--copy"});
  // Preserve originals before any database change. Never replace a prior receipt.
  await savePrivate(output,{mode,origin,createdAt:new Date().toISOString(),...result});
  if(mode==="--apply"||mode==="--rollback"){
    if(env.VOCK_CATALOG_STAGING_BACKUP_VERIFIED!=="YES")throw Error("Verified independent staging backup required");
    const changed=await changeCatalog(result.changes,work=>withDb(tx=>work(async(row,before,after)=>{
      if(row.field==="Set.images")return (await tx.set.updateMany({where:{id:row.id,images:before,...(mode==="--apply"?{isActive:true}:{})},data:{images:after}})).count;
      if(row.field==="SiteSettings.heroImages"&&row.id==="main")return (await tx.siteSettings.updateMany({where:{id:"main",heroImages:before},data:{heroImages:after}})).count;
      throw Error("Unexpected field");
    })),{rollback:mode==="--rollback"});
    console.log(JSON.stringify({changed,mode}));return;
  }
  console.log(JSON.stringify({mode,assets:result.assets,bytes:result.bytes,fields:result.changes.length}));
}
main().catch(()=>{console.error("Catalog migration refused or stopped. No source assets deleted; inspect private receipt and staging configuration. Do not blindly retry.");process.exitCode=1;});
