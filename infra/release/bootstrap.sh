#!/usr/bin/env bash
# Run from the deployment directory as the service user. No credentials in Git.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")/../.."
[[ $PWD == "$HOME/stacks/relicdefenders" ]] || exit 64
root=$PWD
tunnel="$HOME/.cloudflared/relicdefenders.json"
config="$HOME/.cloudflared/relicdefenders.yml"
units="$HOME/.config/systemd/user"
test -s "$tunnel"
.receiver/bin/python -I -B infra/release/test_listener.py
loginctl show-user "$USER" -p Linger | grep -qx 'Linger=yes'
mkdir -p "$units"
if [[ ! -e .env ]]; then
  (
    set -o noclobber
    {
      echo 'RELIC_HOST=relicdefenders.ykdbonte.dev'
      echo 'RELIC_ORIGIN=https://relicdefenders.ykdbonte.dev'
      echo 'RELIC_TAG=loopback'
      for key in AUTH_SECRET ADMIN_PASSWORD DB_PASSWORD REDIS_PASSWORD; do
        printf 'RELIC_%s=%s\n' "$key" "$(openssl rand -hex 36)"
      done
    } > "$root/.env.pending"
  )
  mv .env.pending .env
fi
chmod 600 .env
# Read-only mounts use different in-container UIDs. Keep only the public
# configuration and SQL readable by those users after a private tar extraction.
chmod 644 infra/postgres-init.sql infra/audit.sql infra/release/Caddyfile
# Compose interpolates all profiles before deciding which services to run.
for name in RELIC_GRAFANA_PASSWORD RELIC_GRAFANA_KEY; do
  if ! grep -q "^$name=" .env; then
    printf '%s=%s\n' "$name" "$(openssl rand -hex 36)" >> .env
  fi
done
id=$(jq -er .TunnelID "$tunnel")
[[ $id =~ ^[a-f0-9-]{36}$ ]]
cat > "$config.new" <<EOF
tunnel: $id
credentials-file: $tunnel
ingress:
  - hostname: relicdefenders.ykdbonte.dev
    path: ^/_release$
    service: http://127.0.0.1:18087
  - hostname: relicdefenders.ykdbonte.dev
    service: http://127.0.0.1:18086
  - service: http_status:404
EOF
cloudflared tunnel --config "$config.new" ingress validate
mv "$config.new" "$config"
RELIC_IMAGE=ghcr.io/ykdbontekoe/relicdefenders:unused docker compose --project-name relicdefenders \
  --env-file .env -f infra/compose.yaml -f infra/release/host.yaml config --quiet
install -m 600 infra/release/relicdefenders-{release,tunnel}.service "$units/"
systemctl --user daemon-reload
systemctl --user enable --now relicdefenders-release.service relicdefenders-tunnel.service
systemctl --user is-active relicdefenders-release.service relicdefenders-tunnel.service
