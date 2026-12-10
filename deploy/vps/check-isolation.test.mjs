import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateIsolation} from './check-isolation.mjs';
function fixture(){
 const common={networks:{isolated:null},security_opt:["no-new-privileges:true"],mem_limit:"2g",cpus:1.5,pids_limit:128,logging:{driver:"json-file",options:{"max-size":"10m","max-file":"3"}}};
 const clone=()=>JSON.parse(JSON.stringify(common));
 const secret="b".repeat(64);
 return {name:"vock-vps-rehearsal",networks:{isolated:{name:"vock-vps-rehearsal_isolated",internal:true},frontend:{name:"vock-vps-rehearsal_frontend",internal:true},ingress:{name:"vock-vps-rehearsal_ingress",driver:"bridge",internal:false}},volumes:{dbdata:{name:"vock-vps-rehearsal_dbdata"},mediadata:{name:"vock-vps-rehearsal_mediadata"}},services:{db:{...clone(),environment:{POSTGRES_DB:"vock_vps_rehearsal",POSTGRES_USER:"vock_rehearsal_owner",POSTGRES_PASSWORD:"a".repeat(64),VPS_DB_RUNTIME_PASSWORD:secret},volumes:[{type:"volume",source:"dbdata",target:"/var/lib/postgresql"},{type:"bind",source:"/tmp/repo/deploy/vps/init-runtime.sh",target:"/docker-entrypoint-initdb.d/10-runtime.sh",read_only:true}]},app:{...clone(),networks:{isolated:null,frontend:null},user:"1000:1000",init:true,cap_drop:["ALL"],volumes:[{type:"volume",source:"mediadata",target:"/var/lib/vock-media"}],environment:{VOCK_VPS_REHEARSAL:"1",NODE_ENV:"production",ACCOUNT_EMAIL_MODE:"off",SESSION_SECRET:"c".repeat(64),DATABASE_URL:"postgresql://vock_rehearsal_runtime:"+secret+"@db:5432/vock_vps_rehearsal?schema=public&connection_limit=5"}},gateway:{...clone(),networks:{frontend:null,ingress:null},image:"node:22-bookworm-slim",command:["node","/gateway.mjs"],user:"1000:1000",init:true,read_only:true,cap_drop:["ALL"],mem_limit:"128m",cpus:0.25,pids_limit:32,ports:[{host_ip:"127.0.0.1",published:"3080",target:3000,protocol:"tcp"}],volumes:[{type:"bind",source:"/tmp/repo/deploy/vps/gateway.mjs",target:"/gateway.mjs",read_only:true}]}}};
}
const cases=[
["public gateway",c=>c.services.gateway.ports[0].host_ip="0.0.0.0"],
["direct app port",c=>c.services.app.ports=[{target:3000}]],
["gateway joins database network",c=>c.services.gateway.networks.isolated=null],
["app joins ingress network",c=>c.services.app.networks.ingress=null],
["database joins frontend",c=>c.services.db.networks.frontend=null],
["gateway secrets",c=>c.services.gateway.environment={SECRET:"fixture"}],
["gateway writable root",c=>c.services.gateway.read_only=false],
["gateway mount tampered",c=>c.services.gateway.volumes[0].read_only=false],
["public database",c=>c.services.db.ports=[{target:5432}]],
["host network",c=>c.services.app.network_mode="host"],
["shared network",c=>c.networks.isolated.external=true],
["unisolated network",c=>c.networks.isolated.internal=false],
["shared volume",c=>c.volumes.dbdata.external=true],
["docker socket mount",c=>c.services.app.volumes.push({type:"bind",source:"/var/run/docker.sock",target:"/var/run/docker.sock"})],
["root app",c=>c.services.app.user="0:0"],
["privileged app",c=>c.services.app.privileged=true],
["extra capability",c=>c.services.app.cap_add=["SYS_ADMIN"]],
["disabled security",c=>c.services.app.security_opt=["seccomp=unconfined"]],
["no resource limit",c=>delete c.services.db.mem_limit],
["unbounded logs",c=>delete c.services.db.logging],
["cloud database",c=>c.services.app.environment.DATABASE_URL=c.services.app.environment.DATABASE_URL.replace("@db:","@neon.example:")],
["reused credentials",c=>c.services.app.environment.SESSION_SECRET=c.services.db.environment.POSTGRES_PASSWORD],
["extra secret",c=>c.services.app.environment.BLOB_READ_WRITE_TOKEN="fixture"],
["mutable init",c=>c.services.db.volumes[1].read_only=false],
["wrong project",c=>c.name="trust"],
["shared namespace",c=>c.services.app.pid="host"]
];
test('accepts isolated fixture',()=>assert.equal(validateIsolation(fixture()),true));
for(const [name,mutate] of cases)test(name,()=>{const c=fixture();mutate(c);assert.throws(()=>validateIsolation(c));});
