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
dc up -d --no-build app
echo 'Rehearsal started; verify health and browser workflows separately. No production approval.'
