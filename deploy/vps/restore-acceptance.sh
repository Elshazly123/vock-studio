#!/usr/bin/env bash
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true && "$CI" == true && "$GITHUB_REPOSITORY" == Elshazly123/vock-studio && "$GITHUB_REF" == refs/heads/vock-portfolio-v2 ]]
cd "$(dirname "$0")/../.."
umask 077
dc(){ docker compose --env-file deploy/vps/.env.vps -f deploy/vps/compose.yaml --profile app "$@"; }
db=$(dc ps -q db); app=$(dc ps -q app)
[[ -n "$db" && -n "$app" ]]
for id in "$db" "$app"; do
 [[ "$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project"}}' "$id")" == vock-vps-rehearsal ]]
done
dc stop gateway app
tmp=$(mktemp -d "$RUNNER_TEMP/vock-restore.XXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
mkdir "$tmp/snapshot" "$tmp/snapshot/media" "$tmp/keys"
chmod 700 "$tmp/keys"
dc exec -T db pg_dump -U vock_rehearsal_owner -d vock_vps_rehearsal -Fc > "$tmp/snapshot/database.dump"
dc exec -T db pg_restore --list < "$tmp/snapshot/database.dump" >/dev/null
docker cp "$app:/var/lib/vock-media/." "$tmp/snapshot/media"
test -n "$(find "$tmp/snapshot/media" -type f -print -quit)"
gpg --batch --homedir "$tmp/keys" --passphrase '' --quick-generate-key 'Synthetic CI restore <fixture@example.invalid>' rsa2048 encr 1d >/dev/null 2>&1
fpr=$(gpg --batch --homedir "$tmp/keys" --with-colons --list-keys 2>/dev/null | awk -F: '$1=="fpr"&&!found{print $10;found=1}')
PYTHONPATH=deploy/vps python3 - "$tmp" "$fpr" <<'PY'
import sys
from pathlib import Path
from backup_bundle import pack,unpack,digest
p=Path(sys.argv[1]); bundle=p/'backup.gpg'
checksum=pack(p/'snapshot',bundle,p/'keys',sys.argv[2])
unpack(bundle,p/'verified',p/'keys',checksum)
files=lambda root:{x.relative_to(root):digest(x) for x in root.rglob('*') if x.is_file()}
assert files(p/'snapshot')==files(p/'verified')
print('Encrypted actual PostgreSQL dump and media verified byte-for-byte.')
PY
dc exec -T db createdb -U vock_rehearsal_owner vock_vps_restore_check
dc exec -T db pg_restore -U vock_rehearsal_owner -d vock_vps_restore_check --exit-on-error < "$tmp/verified/database.dump"
schema(){ dc exec -T db pg_dump -U vock_rehearsal_owner -d "$1" --schema-only | sed -E '/^\\(un)?restrict /d'; }
schema vock_vps_rehearsal > "$tmp/source.schema"
schema vock_vps_restore_check > "$tmp/restored.schema"
cmp -s "$tmp/source.schema" "$tmp/restored.schema" || { echo 'Restored schema/ACL mismatch'; exit 1; }
fingerprint(){
 dc exec -T db psql -X -qAt -v ON_ERROR_STOP=1 -U vock_rehearsal_owner -d "$1" <<'SQL'
SELECT format('SELECT %L,count(*),md5(coalesce(string_agg(to_jsonb(t)::text,E''\n'' ORDER BY to_jsonb(t)::text),'''')) FROM %I.%I t;',tablename,schemaname,tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
}
fingerprint vock_vps_rehearsal > "$tmp/source.rows"
fingerprint vock_vps_restore_check > "$tmp/restored.rows"
# The isolated release schema contains 40 Prisma models plus the SQL-only capacity guard.
# Check the full inventory and compare every row fingerprint; do not silently accept fewer tables.
expected_tables=41
[[ "$(wc -l < "$tmp/source.rows")" -eq "$expected_tables" ]] || { echo 'Expected 41 public table fingerprints, including accounting, incident and WhatsApp tables'; exit 1; }
cmp -s "$tmp/source.rows" "$tmp/restored.rows" || { echo 'Restored data fingerprint mismatch'; exit 1; }
echo "Actual pg_restore: $expected_tables table fingerprints, schema/ACLs and media hashes match."
