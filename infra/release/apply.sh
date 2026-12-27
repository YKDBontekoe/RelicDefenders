#!/usr/bin/env bash
# A request can select only a digest under this fixed repository and a Git commit.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")/../.."
[[ ${1:-} =~ ^sha256:[a-f0-9]{64}$ && ${2:-} =~ ^[a-f0-9]{40}$ && $# == 2 ]] || exit 64
exec 8>.release-lock
flock -n 8 || { echo "Another release is active" >&2; exit 1; }
image="ghcr.io/ykdbontekoe/relicdefenders@$1"
sha=$2
state=.production
mkdir -p "$state/backup"
old=''
if [[ -f $state/current ]]; then
  read -r old old_sha < "$state/current"
  [[ $old =~ ^ghcr.io/ykdbontekoe/relicdefenders@sha256:[0-9a-f]{64}$ && $old_sha =~ ^[0-9a-f]{40}$ ]]
fi
dc() {
  RELIC_IMAGE=$image docker compose --project-name relicdefenders --env-file .env \
    -f infra/compose.yaml -f infra/release/host.yaml "$@"
}
release_ready() {
  local build="$1"
  curl -fsS --max-time 8 http://127.0.0.1:18086/api/release | jq -e --arg b "$build" '.build==$b' >/dev/null &&
    curl -fsS --max-time 8 http://127.0.0.1:18086/release-manifest.json | jq -e --arg b "$build" '.build==$b' >/dev/null
}
counters() {
  dc exec -T game node --input-type=module -e '
    const r=await fetch("http://127.0.0.1:4210/metrics",{signal:AbortSignal.timeout(6000)});
    if(!r.ok) throw Error("Status unavailable");
    const m=Object.fromEntries((await r.text()).trim().split("\n").map(row=>row.split(" ")));
    console.log(["draining","rooms","players","settlements_pending","settlements_held","settlements_unwritten"].map(k=>m["relic_"+k]??"unknown").join(" "));
  '
}
drained=false
replacing=false
fail_safe() {
  local code=$?
  trap - EXIT INT TERM
  if [[ $code != 0 && -n "$old" ]]; then
    image=$old
    if [[ $replacing == true ]]; then
      echo "Restoring the previous image $old_sha. The database is preserved." >&2
      dc up -d --no-deps --no-build --wait --wait-timeout 120 game &&
        dc up -d --no-deps --no-build --wait --wait-timeout 60 gateway &&
        release_ready "$old_sha" || echo "Rollback needs operator attention" >&2
    fi
    if [[ $drained == true && $(counters) == "1 "* ]]; then
      docker kill --signal SIGUSR2 "$(dc ps -q game)" >/dev/null
    fi
  fi
  exit "$code"
}
trap fail_safe EXIT
trap 'exit 1' INT TERM
dc config --quiet
# The game package is public. Do not send credentials for other stacks to GHCR.
# Compose reuses this local digest, including when restoring a prior release.
mkdir -p "$state/public-pull"
[[ ! -e "$state/public-pull/config.json" ]] || { echo "Expected an empty Docker profile." >&2; exit 1; }
docker --config "$state/public-pull" pull --quiet "$image"
[[ $(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image") == "$sha" ]]
if [[ $old == "$image" ]] && release_ready "$sha"; then echo "$sha is already live."; exit 0; fi
if [[ -n "$old" ]]; then
  before=$(counters)
  [[ $before == "0 "* ]] || { echo 'Operator drain in progress' >&2; exit 1; }
  docker kill --signal SIGUSR2 "$(dc ps -q game)" >/dev/null
  drained=true
  echo 'Waiting for rooms to finish and rewards to commit.'
  until [[ $(counters) == '1 0 0 0 0 0' ]]; do
    if (( SECONDS > 2700 )); then echo 'Active rooms or pending saves. Keeping the current build.' >&2; exit 1; fi
    sleep 5
  done
  # The host-only backup directory is mode 0700. Refuse an unreadable dump.
  backup=$state/backup/"$(date -u +%Y%m%dT%H%M%SZ)-$old_sha.dump"
  dc exec -T postgres pg_dump -Fc -U relic_admin -d relic > "$backup.part"
  dc exec -T postgres pg_restore --list < "$backup.part" >/dev/null
  mv "$backup.part" "$backup"
  [[ $(counters) == '1 0 0 0 0 0' ]]
else
  dc up -d --no-build --wait --wait-timeout 150 postgres redis
fi
replacing=true
dc up -d --no-deps --no-build --wait --wait-timeout 150 game
dc up -d --no-deps --no-build --wait --wait-timeout 90 gateway
release_ready "$sha"
dc exec -T game node --input-type=module < infra/release/check.mjs
if [[ -n "$old" ]]; then cp "$state/current" "$state/previous"; fi
printf '%s %s\n' "$image" "$sha" > "$state/pending"
mv "$state/pending" "$state/current"
echo "Relic Defenders is serving $sha"
