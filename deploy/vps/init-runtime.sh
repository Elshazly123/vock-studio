#!/bin/sh
set -eu
# Fresh local volume only; no app schema, no production credentials.
case "$VPS_DB_RUNTIME_PASSWORD" in *[!0-9a-f]*|'') exit 1;; esac
[ "${#VPS_DB_RUNTIME_PASSWORD}" -eq 64 ]
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<'SQL'
\getenv runtime_password VPS_DB_RUNTIME_PASSWORD
CREATE ROLE vock_rehearsal_runtime LOGIN PASSWORD :'runtime_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 12;
REVOKE CONNECT,CREATE,TEMPORARY ON DATABASE vock_vps_rehearsal FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
GRANT CONNECT ON DATABASE vock_vps_rehearsal TO vock_rehearsal_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO vock_rehearsal_runtime;
SQL
