#!/usr/bin/env bash
# Inspect only the local synthetic rehearsal stack. No network probes to public services.
set -euo pipefail
cd "$(dirname "$0")/../.."
if env | grep -Eq '^(DOCKER_HOST|DOCKER_CONTEXT|COMPOSE_FILE|COMPOSE_PROJECT_NAME)='; then exit 1; fi
[[ "$(docker context show)" == default ]] || exit 1
docker context inspect default --format '{{.Endpoints.docker.Host}}' | grep -Eq '^(unix:///var/run/docker.sock|npipe:////./pipe/docker_engine)$'
dc(){ docker compose --env-file deploy/vps/.env.vps -f deploy/vps/compose.yaml --profile app "$@"; }
db=$(dc ps -q db); app=$(dc ps -q app); gateway=$(dc ps -q gateway)
for id in "$db" "$app" "$gateway"; do
  [[ "$id" =~ ^[a-f0-9]{64}$ ]] || { echo 'Missing rehearsal container' >&2; exit 1; }
  [[ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$id")" == vock-vps-rehearsal ]] || exit 1
  [[ "$(docker inspect --format '{{.State.Running}}' "$id")" == true ]] || exit 1
done
for pair in "$db:db" "$app:app" "$gateway:gateway"; do
  id=${pair%:*}; service=${pair##*:}
  [[ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.service"}}' "$id")" == "$service" ]] || exit 1
done
networks(){ docker inspect --format '{{range $k, $v := .NetworkSettings.Networks}}{{println $k}}{{end}}' "$1" | sed '/^$/d' | sort | paste -sd ',' -; }
prefix=vock-vps-rehearsal_
[[ "$(networks "$db")" == "${prefix}isolated" ]]
[[ "$(networks "$app")" == "${prefix}frontend,${prefix}isolated" ]]
[[ "$(networks "$gateway")" == "${prefix}frontend,${prefix}ingress" ]]
for network in isolated frontend ingress; do
  expected=true; [[ "$network" != ingress ]] || expected=false
  [[ "$(docker network inspect --format '{{.Internal}}' "$prefix$network")" == "$expected" ]]
  [[ "$(docker network inspect --format '{{.Driver}}' "$prefix$network")" == bridge ]]
done
for id in "$db" "$app"; do
  docker inspect --format '{{json .HostConfig.PortBindings}}' "$id" | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{const p=JSON.parse(s);if(p&&Object.keys(p).length)process.exitCode=1})'
done
[[ "$(dc port gateway 3000)" == 127.0.0.1:3080 ]]
echo 'Runtime network membership, internal flags and loopback port bindings passed.'
# Positive control: application must be able to connect to the exact private DB endpoint.
# Negative control: gateway must not connect to that same endpoint, even by address.
db4=$(docker inspect --format '{{(index .NetworkSettings.Networks "vock-vps-rehearsal_isolated").IPAddress}}' "$db")
db6=$(docker inspect --format '{{(index .NetworkSettings.Networks "vock-vps-rehearsal_isolated").GlobalIPv6Address}}' "$db")
[[ -n "$db4" ]] || exit 1
# Only inspect addresses returned from the verified local container; never print them.
probe='const net=require("node:net");const [host,mode]=process.argv.slice(1);if(!net.isIP(host))process.exit(1);const s=net.createConnection({host,port:5432});let done=false;function finish(ok,label){if(done)return;done=true;s.destroy();console.log(mode+" "+label);process.exitCode=ok?0:1;}s.on("connect",()=>finish(mode==="allow","TCP connected"));s.on("error",e=>finish(mode==="deny"&&["ECONNREFUSED","EHOSTUNREACH","ENETUNREACH","ETIMEDOUT","EACCES","EPERM"].includes(e.code),"TCP "+e.code));s.setTimeout(2500,()=>finish(mode==="deny","TCP timeout"));'
for addr in "$db4" "$db6"; do
  [[ -n "$addr" ]] || continue
  dc exec -T app node -e "$probe" "$addr" allow
  dc exec -T gateway node -e "$probe" "$addr" deny
done
# DNS is supplemental. A temporary resolver failure alone is not evidence of network isolation.
# If it actually resolves, fail closed. Network membership and direct TCP were verified above.
dc exec -T gateway node -e 'const dns=require("node:dns");const timer=setTimeout(()=>{console.error("DNS check timed out");process.exit(1)},10000);dns.lookup("db",(e)=>{clearTimeout(timer);if(!e){console.error("Gateway unexpectedly resolved db");process.exitCode=1;return}console.log("Gateway DNS negative: "+e.code);if(!["ENOTFOUND","EAI_AGAIN","EAI_FAIL"].includes(e.code))process.exitCode=1;});'
echo 'Runtime database isolation passed (positive and negative TCP controls).'
