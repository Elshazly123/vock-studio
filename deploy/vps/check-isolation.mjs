import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
export function validateIsolation(c) {
 const fail=msg=>{throw Error(msg)};
 const keys=(o)=>Object.keys(o??{}).sort().join(",");
 const only=(o,n)=>keys(o)===n.split(",").sort().join(",");
 const absent=(s,keys)=>keys.every(k=>s[k]===undefined||s[k]===false||s[k]===""||(Array.isArray(s[k])&&s[k].length===0));
 const memory=v=>{const m=/^(\d+)([kmg]b?)?$/i.exec(String(v));return m?Number(m[1])*(m[2]?1024**({k:1,m:2,g:3}[m[2][0].toLowerCase()]):1):NaN;};
 if(c.name!=="vock-vps-rehearsal"||!only(c.services,"app,db,gateway")||!only(c.networks,"isolated,frontend,ingress")||!only(c.volumes,"dbdata,mediadata"))fail("Unexpected project or shared resources");
 for(const [name,n] of Object.entries(c.networks)){
  if((name==="ingress"?Boolean(n.internal):n.internal!==true)||n.external||n.name!=="vock-vps-rehearsal_"+name||(n.driver&&n.driver!=="bridge")||n.driver_opts||n.ipam?.config?.some(x=>x.gateway))fail("Network policy rejected: "+name);
 }
 for(const k of ["dbdata","mediadata"]){const v=c.volumes[k];if(v.external||v.name!=="vock-vps-rehearsal_"+k||(v.driver&&v.driver!=="local")||v.driver_opts)fail("Volume is not private");}
 for(const [name,s] of Object.entries(c.services)){
  if(!only(s.networks,({db:"isolated",app:"isolated,frontend",gateway:"frontend,ingress"})[name])||!absent(s,["privileged","network_mode","pid","ipc","uts","devices","device_cgroup_rules","cap_add","volumes_from","extra_hosts","links","external_links","container_name","sysctls","runtime"]))fail("Unexpected privilege or shared namespace: "+name);
  if(!Array.isArray(s.security_opt)||!s.security_opt.some(x=>["no-new-privileges:true","no-new-privileges=true"].includes(x))||s.security_opt.some(x=>!["no-new-privileges:true","no-new-privileges=true"].includes(x)))fail("Security options rejected: "+name);
  if(!(memory(s.mem_limit)>0&&memory(s.mem_limit)<=2147483648&&Number(s.cpus)>0&&Number(s.cpus)<=1.5&&Number(s.pids_limit)>0&&Number(s.pids_limit)<=128))fail("Missing resource bounds: "+name);
  if(s.logging?.driver!=="json-file"||s.logging.options?.["max-size"]!=="10m"||String(s.logging.options?.["max-file"])!=="3")fail("Log bounds missing: "+name);
 }
 const a=c.services.app,d=c.services.db,g=c.services.gateway;
 if(a.user!=="1000:1000"||a.init!==true||a.cap_drop?.length!==1||a.cap_drop[0]!=="ALL")fail("App is not least privilege");
 if(d.ports?.length||d.expose?.length||a.ports?.length)fail("Database or application port exposed");
 if(g.ports?.length!==1||g.ports[0].host_ip!=="127.0.0.1"||String(g.ports[0].published)!=="3080"||Number(g.ports[0].target)!==3000||(g.ports[0].protocol??"tcp")!=="tcp")fail("Gateway port must be loopback only");
 if(g.user!=="1000:1000"||g.init!==true||g.read_only!==true||g.cap_drop?.length!==1||g.cap_drop[0]!=="ALL"||memory(g.mem_limit)>134217728||Number(g.cpus)>0.25||Number(g.pids_limit)>32||g.image!=="node:22-bookworm-slim"||JSON.stringify(g.command)!=='["node","/gateway.mjs"]'||keys(g.environment)||g.build||g.env_file)fail("Gateway privilege or configuration rejected");
 const gm=g.volumes??[];
 if(gm.length!==1||gm[0].type!=="bind"||gm[0].target!=="/gateway.mjs"||gm[0].read_only!==true||typeof gm[0].source!=="string"||!gm[0].source.endsWith("/deploy/vps/gateway.mjs"))fail("Gateway mounts rejected");
 if(a.volumes?.length!==1||a.volumes[0].type!=="volume"||a.volumes[0].source!=="mediadata"||a.volumes[0].target!=="/var/lib/vock-media")fail("App mounts rejected");
 const mounts=d.volumes??[];
 if(mounts.length!==2||!mounts.some(m=>m.type==="volume"&&m.source==="dbdata"&&m.target==="/var/lib/postgresql")||!mounts.some(m=>m.type==="bind"&&m.target==="/docker-entrypoint-initdb.d/10-runtime.sh"&&m.read_only===true&&typeof m.source==="string"&&/[/\\]deploy[/\\]vps[/\\]init-runtime\.sh$/.test(m.source)))fail("Database mounts rejected");
 const de=d.environment??{},ae=a.environment??{};
 if(!only(de,"POSTGRES_DB,POSTGRES_PASSWORD,POSTGRES_USER,VPS_DB_RUNTIME_PASSWORD")||!only(ae,"ACCOUNT_EMAIL_MODE,DATABASE_URL,NODE_ENV,SESSION_SECRET,VOCK_VPS_REHEARSAL"))fail("Unexpected environment values");
 const secrets=[de.POSTGRES_PASSWORD,de.VPS_DB_RUNTIME_PASSWORD,ae.SESSION_SECRET];
 if(secrets.some(x=>typeof x!=="string"||!/^[a-f0-9]{64}$/.test(x))||new Set(secrets).size!==3)fail("Separate strong secrets required");
 if(de.POSTGRES_DB!=="vock_vps_rehearsal"||de.POSTGRES_USER!=="vock_rehearsal_owner"||ae.VOCK_VPS_REHEARSAL!=="1"||ae.NODE_ENV!=="production"||ae.ACCOUNT_EMAIL_MODE!=="off"||ae.DATABASE_URL!=="postgresql://vock_rehearsal_runtime:"+de.VPS_DB_RUNTIME_PASSWORD+"@db:5432/vock_vps_rehearsal?schema=public&connection_limit=5")fail("Unexpected database or deployment identity");
 return true;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){try{let raw='';for await(const chunk of process.stdin){raw+=chunk;if(raw.length>1048576)throw Error('Input too large');}validateIsolation(JSON.parse(raw));console.log('Rehearsal isolation policy passed.');}catch{console.error('Isolation policy refused configuration. No credentials printed.');process.exitCode=1;}}
