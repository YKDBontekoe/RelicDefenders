#!/bin/sh
# Runs inside the freshly created PostgreSQL container with the decrypted
# archive on standard input. An existing database is never a valid target.
set -eu
export PGUSER="$1" PGDATABASE="$2"
empty=$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema')")
test "$empty" = 0 || { echo 'Refusing to overwrite an existing database.' >&2; exit 1; }
IFS= read -r signature && test "$signature" = relic-backup-v1 || exit 1
IFS= read -r manifest
IFS= read -r expected
test -n "$expected"
pg_restore --single-transaction --exit-on-error --no-owner --no-acl -d "$PGDATABASE"
actual=$(psql -X -qAt -v ON_ERROR_STOP=1 -f /opt/relic-audit.sql)
test "$actual" = "$expected" || { echo 'Snapshot count mismatch' >&2; exit 1; }
printf '%s\n' "$actual"
printf '%s\n' "$manifest" | psql -X -qAt -v ON_ERROR_STOP=1 -c "
  CREATE TEMP TABLE release_info(payload jsonb);
  COPY release_info FROM STDIN;
  SELECT payload->>'content', jsonb_array_length(payload->'assets') FROM release_info;"
