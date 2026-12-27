#!/usr/bin/env bash
# The host streams an exported PostgreSQL snapshot and the client manifest
# through GnuPG. Only ciphertext is written to the backup destination.
set -euo pipefail
umask 077
infra=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
ops="$infra/ops.sh"
image=postgres:17-alpine@sha256:d5daad18926b71c3d663f358af0aea798670cb79fb550c106d19662a9d1627ef
started=$SECONDS
fail() { echo "$*" >&2; exit 1; }

# Include two short JSON headers before the custom-format pg_dump stream.
# The SQL checks and pg_dump see the same snapshot even with live players.
snapshot() {
  local manifest backend
  manifest=$("$ops" exec -T web cat /srv/release-manifest.json) || return 1
  backend=$("$ops" exec -T game cat /app/apps/client/dist/release-manifest.json) || return 1
  [[ "$manifest" == *'"assets":['* && "$manifest" == "$backend" ]] || fail 'Web and game manifests do not match.'
  printf 'relic-backup-v1\n%s\n' "$manifest"
  # Variables here are intentionally expanded by the shell inside PostgreSQL.
  # shellcheck disable=SC2016
  "$ops" exec -T postgres sh -ec '
    audit=$(mktemp)
    trap '\''rm -f -- "$audit"'\'' EXIT
    psql -X -qAt --set ON_ERROR_STOP=1 --set "audit=$audit" -U relic_admin -d relic
  ' <<'SQL'
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snap \gset
\setenv SNAPSHOT :snap
\setenv AUDIT :audit
\o :audit
\i /opt/relic-audit.sql
\o
\! cat "$AUDIT" && pg_dump -U relic_admin -d relic --format=custom --no-owner --no-acl --snapshot="$SNAPSHOT"
\if :SHELL_ERROR
  DO $$ BEGIN RAISE EXCEPTION 'pg_dump failed'; END $$;
\endif
COMMIT;
SQL
}

backup() {
  local directory=${1:-} recipient=${2:-} filename
  [[ -n "$directory" && -d "$directory" ]] || fail 'Supply an existing private backup directory.'
  [[ "$recipient" =~ ^([0-9A-Fa-f]{40}|[0-9A-Fa-f]{64})$ ]] || fail 'Supply a complete GnuPG recipient fingerprint.'
  filename="$directory/relic-$(date -u +%Y%m%dT%H%M%SZ)-$(openssl rand -hex 4).gpg"
  # GnuPG refuses to overwrite an existing output in batch mode.
  snapshot | gpg --no-options --batch --trust-model always --no-encrypt-to \
    --recipient "$recipient" --compress-algo none --output "$filename.partial" --encrypt
  [[ -s "$filename.partial" ]] || fail 'No encrypted data produced.'
  mv -- "$filename.partial" "$filename"
  printf '%s\n' "$filename"
}

# Never accept a database URL or an existing container as a restore target.
# Mount only the read-only verification script. All restored data lives on
# temporary storage, and the PostgreSQL server listens on a local socket only.
drill() {
  local backup=${1:-} ready=0 seconds
  [[ -n "$backup" && -f "$backup" ]] || fail 'Supply the encrypted backup file.'
  command -v gpg >/dev/null
  drill_id=$(docker run --detach --rm --network none \
    --tmpfs "/var/lib/postgresql/data:size=${RELIC_DRILL_SIZE:-512m},mode=0700" \
    --volume "$infra/audit.sql:/opt/relic-audit.sql:ro" \
    --env POSTGRES_USER=drill --env POSTGRES_DB=drill --env POSTGRES_HOST_AUTH_METHOD=trust \
    "$image" -c listen_addresses='')
  [[ "$drill_id" =~ ^[0-9a-f]{64}$ ]] || fail 'Could not create the disposable database.'
  trap 'docker stop --timeout 5 "$drill_id" >/dev/null' EXIT
  for ((seconds=0;seconds<60;seconds++)); do
    # Wait for the final postmaster, not the short-lived initdb server.
    if docker exec "$drill_id" sh -ec 'test "$(cat /proc/1/comm)" = postgres && pg_isready -q -U drill -d drill'; then
      ready=1
      break
    fi
    sleep 1
  done
  [[ $ready == 1 ]] || fail 'Disposable database did not start.'
  gpg --no-options --batch --decrypt -- "$backup" | \
    docker exec --interactive "$drill_id" sh -ec "$(cat "$infra/restore.sh")" restore drill drill
  printf 'Recovery verified in %ss. Discarding the isolated database.\n' "$((SECONDS-started))"
}

# A retained recovery copy is an entirely new project and volume. It starts
# no public services. Never point this process at a caller-supplied database.
recover() {
  local backup=${1:-} volume
  [[ -n "$backup" && -f "$backup" ]] || fail 'Supply the encrypted backup file.'
  gpg --no-options --batch --decrypt -- "$backup" >/dev/null
  RELIC_PROJECT="relic-recovery-$(date -u +%Y%m%d%H%M%S)-$(openssl rand -hex 4)"
  export RELIC_PROJECT
  volume="${RELIC_PROJECT}_postgres-data"
  if docker volume inspect "$volume" >/dev/null 2>&1; then fail 'Recovery volume already exists.'; fi
  printf 'Creating independent project %s\n' "$RELIC_PROJECT"
  "$ops" up -d --wait --no-deps postgres
  trap '"$ops" stop postgres' EXIT
  gpg --no-options --batch --decrypt -- "$backup" | \
    "$ops" exec -T postgres sh -ec "$(cat "$infra/restore.sh")" restore relic relic
  printf 'Recovery copy verified. Use RELIC_PROJECT=%s to access it.\n' "$RELIC_PROJECT"
}

case "${1:-}" in
  backup) shift; backup "$@";;
  recover) shift; recover "$@";;
  drill) shift; drill "$@";;
  *) fail 'Use infra/ops.sh backup PATH FINGERPRINT or infra/ops.sh drill|recover ARCHIVE.';;
esac
