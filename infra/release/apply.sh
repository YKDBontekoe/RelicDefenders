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
mkdir -p "$state/backup" "$state/admission"
chmod 755 "$state/admission"
# Only the public revision and desired state enter the read-only mount.
gate() {
  printf '%s %s\n' "$1" "$2" > "$state/admission/next"
  chmod 644 "$state/admission/next"
  mv "$state/admission/next" "$state/admission/state"
}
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
admitting() {
  curl -fsS --max-time 8 http://127.0.0.1:18086/api/release |
    jq -e --arg b "$1" '.build==$b and (.maintenance==null or (.maintenance=="open" and .healthy==true))' >/dev/null
}
counters() {
  dc exec -T game node --input-type=module -e '
    const r=await fetch("http://127.0.0.1:4210/metrics",{signal:AbortSignal.timeout(6000)});
    if(!r.ok) throw Error("Status unavailable");
    const m=Object.fromEntries((await r.text()).trim().split("\n").map(row=>row.split(" ")));
    const managed=m.relic_managed??"0";
    if(managed==="0") m.relic_writes??="0";
    console.log(["draining","rooms","players","settlements_pending","settlements_held","settlements_unwritten","writes"].map(k=>m["relic_"+k]??"unknown").join(" "),managed);
  '
}
empty() {
  [[ $1 == "1 0 0 0 0 0 0 $managed" ]]
}
log_counts() {
  local drain rooms players pending held unwritten writes control
  read -r drain rooms players pending held unwritten writes control <<< "$1"
  printf '{"event":"%s","elapsed_s":%d,"draining":%s,"rooms":%s,"players":%s,"pending":%s,"held":%s,"unwritten":%s,"writes":%s,"managed":%s}\n' \
    "$2" "$((SECONDS-start))" "$drain" "$rooms" "$players" "$pending" "$held" "$unwritten" "$writes" "$control" >&2
}
drained=false
published=false
committed=false
replacing=false
fail_safe() {
  local code=$?
  trap - EXIT INT TERM
  if [[ $code != 0 && $committed == false && -n "$old" ]]; then
    image=$old
    if [[ $published == true ]]; then cp "$state/previous" "$state/current"; fi
    if [[ $drained == true ]]; then gate open "$old_sha"; fi
    if [[ $replacing == true ]]; then
      echo "Restoring the previous image $old_sha. The database is preserved." >&2
      dc up -d --no-deps --no-build --wait --wait-timeout 120 game &&
        dc up -d --no-deps --no-build --wait --wait-timeout 60 gateway &&
        release_ready "$old_sha" || echo "Rollback needs operator attention" >&2
    fi
    if [[ $drained == true ]]; then
      if [[ $managed == 0 && $(counters) == "1 "* ]]; then
        docker kill --signal SIGUSR2 "$(dc ps -q game)" >/dev/null
      fi
      for _ in {1..10}; do
        if [[ $(counters) == "0 "* ]] && release_ready "$old_sha" && admitting "$old_sha"; then
          echo 'Previous build accepting parties.' >&2
          exit "$code"
        fi
        sleep 1
      done
      echo 'Could not confirm admission recovery. Operator attention required.' >&2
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
if [[ $old == "$image" ]] && release_ready "$sha" && admitting "$sha"; then echo "$sha is already live."; exit 0; fi
docker run --rm -i --network none --read-only --cap-drop ALL --entrypoint node "$image" \
  --input-type=module - --offline < infra/release/check.mjs
if [[ -n "$old" ]]; then
  before=$(counters)
  [[ $before =~ ^0(\ [0-9]+){6}\ [01]$ ]] || { echo 'Operator drain or invalid metrics' >&2; exit 1; }
  managed=${before##* }
  start=$SECONDS
  drained=true
  if [[ $managed == 1 ]]; then
    gate drain "$old_sha"
  else
    docker kill --signal SIGUSR2 "$(dc ps -q game)" >/dev/null
  fi
  while true; do
    counts=$(counters) || { echo 'Drain metrics unavailable' >&2; exit 1; }
    [[ $counts =~ ^[01](\ [0-9]+){6}\ [01]$ ]] || { echo 'Invalid drain metrics' >&2; exit 1; }
    if empty "$counts"; then log_counts "$counts" drained; break; fi
    if (( SECONDS-start >= 2700 )); then log_counts "$counts" drain_timeout; exit 1; fi
    log_counts "$counts" draining
    sleep 5
  done
  # The host-only backup directory is mode 0700. Refuse an unreadable dump.
  backup=$state/backup/"$(date -u +%Y%m%dT%H%M%SZ)-$old_sha.dump"
  dc exec -T postgres pg_dump -Fc -U relic_admin -d relic > "$backup.part"
  dc exec -T postgres pg_restore --list < "$backup.part" >/dev/null
  mv "$backup.part" "$backup"
  empty "$(counters)" || { echo "Drain changed during backup" >&2; exit 1; }
else
  dc up -d --no-build --wait --wait-timeout 150 postgres redis
fi
gate validating "$sha"
swap=$SECONDS
replacing=true
dc up -d --no-deps --no-build --wait --wait-timeout 150 game
dc up -d --no-deps --no-build --wait --wait-timeout 90 gateway
release_ready "$sha"
dc exec -T game node --input-type=module < infra/release/check.mjs
if [[ -n "$old" ]]; then cp "$state/current" "$state/previous"; fi
printf '%s %s\n' "$image" "$sha" > "$state/pending"
published=true
mv "$state/pending" "$state/current"
# Commit point. Never roll back underneath a newly admitted mission.
trap '' INT TERM
gate open "$sha"
committed=true
admitted=false
printf '{"event":"replacement_validated","elapsed_s":%d}\n' "$((SECONDS-swap))"
for _ in {1..10}; do
  if admitting "$sha"; then admitted=true; break; fi
  sleep 1
done
[[ $admitted == true ]] || {
  echo 'Validated image committed but admissions unconfirmed. Inspect the gate and service health.' >&2
  exit 1
}
echo "Relic Defenders is serving $sha"
