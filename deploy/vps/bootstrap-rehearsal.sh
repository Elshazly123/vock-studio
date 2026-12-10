#!/usr/bin/env bash
# Trusted local Docker only, synthetic data. Never run against production.
set -euo pipefail
cd "$(dirname "$0")/../.."
umask 077
if env | grep -Eq '^(DOCKER_HOST|DOCKER_CONTEXT|COMPOSE_FILE|COMPOSE_PROJECT_NAME)='; then
  echo 'Refusing custom Docker/Compose target.' >&2; exit 1
fi
[[ "$(docker context show)" == default ]] || { echo 'Use reviewed local Docker context.' >&2; exit 1; }
docker context inspect default --format '{{.Endpoints.docker.Host}}' | grep -Eq '^(unix:///var/run/docker.sock|npipe:////./pipe/docker_engine)$'
envfile=deploy/vps/.env.vps
if [[ ! -e "$envfile" ]]; then
  (set -o noclobber; node -e 'const {randomBytes}=require("node:crypto");for(const k of ["VPS_DB_OWNER_PASSWORD","VPS_DB_RUNTIME_PASSWORD","VPS_SESSION_SECRET"])console.log(k+"="+randomBytes(32).toString("hex"))' > "$envfile")
fi
[[ -f "$envfile" && ! -L "$envfile" ]] || exit 1
chmod 600 "$envfile"
dc(){ docker compose --env-file "$envfile" -f deploy/vps/compose.yaml --profile app "$@"; }
dc config --format json | node deploy/vps/check-isolation.mjs
node --test deploy/vps/check-isolation.test.mjs deploy/vps/preflight.test.mjs src/lib/local-media.test.mjs scripts/image-migration.test.mjs
dc build app
dc up -d --wait db
dc exec -T db psql -X -v ON_ERROR_STOP=1 -U vock_rehearsal_owner -d vock_vps_rehearsal < deploy/vps/rehearsal-schema.sql
# Verify schema and runtime grants before any synthetic inserts.
dc run --rm -T --no-deps app node deploy/vps/verify-db.mjs
mkdir -p -m 700 deploy/vps/private
[[ ! -L deploy/vps/private ]] || exit 1
(set -o noclobber; node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > deploy/vps/private/qa-owner-password)
dc run --rm -T --no-deps app node deploy/vps/synthetic-owner.mjs < deploy/vps/private/qa-owner-password
dc run --rm -T --no-deps app node deploy/vps/booking-acceptance.mjs
dc up -d --no-build app gateway
# Only the gateway publishes the loopback port; application and database remain internal.
[[ "$(dc port gateway 3000)" == "127.0.0.1:3080" ]] || { echo "Gateway port is not loopback-only" >&2; exit 1; }
ready=0
for attempt in $(seq 1 30); do
  if curl --noproxy '*' --fail --silent --max-time 3 http://127.0.0.1:3080/api/health >/dev/null; then ready=1; break; fi
  sleep 2
done
if [[ "$ready" != 1 ]]; then
  echo 'Local readiness failed; collecting bounded diagnostics.' >&2
  dc ps --all
  # Do not print environment, connection strings, or request bodies.
  dc exec -T app node -e 'fetch("http://127.0.0.1:3000/api/health",{signal:AbortSignal.timeout(3000)}).then(r=>{console.log("Inside app health HTTP",r.status);if(!r.ok)process.exitCode=1}).catch(e=>{console.error("Inside app health failed",e.cause?.code??e.name);process.exitCode=1})' || true
  curl --noproxy '*' --silent --max-time 3 -o /dev/null -w 'Host health HTTP %{http_code}\n' http://127.0.0.1:3080/api/health || true
  if [[ "${GITHUB_ACTIONS:-}" == true && "${CI:-}" == true ]]; then
    # Only synthetic ephemeral CI data; suppress connection URLs and hex secrets.
    dc logs --no-color --tail 40 app gateway 2>&1 | sed -E 's#postgres(ql)?://[^[:space:]]+#[REDACTED URL]#g; s/[[:xdigit:]]{64}/[REDACTED]/g' || true
  fi
  exit 1
fi
for path in / /sets /pricing /portfolio /admin/login /book/qa-set-a; do
  curl --noproxy '*' --fail --silent --max-time 10 "http://127.0.0.1:3080$path" >/dev/null
  echo "Smoke passed: $path"
done
# Verify the database cannot be resolved from the gateway network.
dc exec -T gateway node -e 'require("node:dns").lookup("db",err=>{if(!err){console.error("Gateway must not resolve database");process.exitCode=1}else if(err.code!=="ENOTFOUND"){console.error("Unexpected DNS result");process.exitCode=1}else console.log("Gateway cannot resolve database")})'
echo 'Synthetic login: qa-owner; password file deploy/vps/private/qa-owner-password (do not share).'
echo 'Rehearsal started; verify health and browser workflows separately. No production approval.'
