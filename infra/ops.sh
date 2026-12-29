#!/usr/bin/env bash
# Keep the hosted Compose project separate from local development.
set -euo pipefail
umask 077
infra=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
root=$(dirname -- "$infra")
file=${RELIC_CONFIG:-"$root/.data/hosted.env"}
project=${RELIC_PROJECT:-relic-hosted}
if [[ "$project" == relic-defenders ]]; then
  echo 'Choose a project distinct from the local development services.' >&2
  exit 2
fi
compose=(docker compose --project-name "$project" --env-file "$file" --file "$infra/compose.yaml")
case "${1:-}" in
  init)
    command -v openssl >/dev/null
    mkdir -p -- "$(dirname -- "$file")"
    set -o noclobber
    if [[ -e "$file" || -L "$file" ]]; then
      echo 'Already initialized. Existing secrets were left intact.' >&2
      exit 1
    fi
    {
      cat <<'CONFIG'
# Private, loopback-only configuration. See docs/Operations.md before publishing.
RELIC_HOST=localhost
RELIC_ORIGIN=https://localhost:48443
RELIC_BIND=127.0.0.1
RELIC_HTTPS_PORT=48443
RELIC_HTTP_PORT=48080
RELIC_GRAFANA_PORT=43000
RELIC_PROM_PORT=49090
RELIC_TELEMETRY_EXPORT=false
RELIC_TAG=local-001

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
DISCORD_CLIENT_ID=
DISCORD_CLIENT_SECRET=
ICE_URL=
CONFIG
      for key in AUTH_SECRET ADMIN_PASSWORD DB_PASSWORD REDIS_PASSWORD GRAFANA_PASSWORD GRAFANA_KEY; do
        token=$(openssl rand -hex 32)
        printf 'RELIC_%s=%s\n' "$key" "$token"
      done
    } > "$file"
    printf 'Private configuration created at %s\n' "$file"
    ;;
  drain|resume)
    desired=0
    if [[ $1 == drain ]]; then desired=1; fi
    drain_state() {
      "${compose[@]}" exec -T game node -e '
        fetch("http://127.0.0.1:4210/metrics")
          .then(r=>r.text()).then(text=>console.log(text.match(/^relic_draining ([01])$/m)[1]))'
    }
    if [[ $(drain_state) != "$desired" ]]; then
      # Node receives the drain signal directly as PID 1.
      container=$("${compose[@]}" ps -q game)
      [[ -n "$container" ]] || { echo "Start the game first." >&2; exit 1; }
      docker kill --signal SIGUSR2 "$container" >/dev/null
    fi
    [[ $(drain_state) == "$desired" ]] || { echo 'Drain state did not change.' >&2; exit 1; }
    printf 'relic_draining %d\n' "$desired"
    ;;
  verify)
    "${compose[@]}" exec -T game node --input-type=module < "$infra/verify.mjs"
    ;;
  status)
    "${compose[@]}" exec -T game node -e 'async function status(){
      for(const path of ["live","ready","metrics"]){
        const r=await fetch("http://127.0.0.1:4210/"+path);
        console.log(path,r.status,await r.text())
      }
    } status()'
    ;;
  backup|drill|recover)
    exec "$infra/recovery.sh" "$@"
    ;;
  ""|help)
    echo 'Usage: infra/ops.sh init | status | verify | drain | resume | backup DESTINATION FINGERPRINT | drill BACKUP | recover BACKUP | <docker compose arguments>'
    ;;
  *)
    exec "${compose[@]}" "$@"
    ;;
esac
