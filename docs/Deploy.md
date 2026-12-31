# Deploy Relic Defenders

The production game is served from [relicdefenders.ykdbonte.dev](https://relicdefenders.ykdbonte.dev). Players need an up-to-date browser with WebGPU and hardware acceleration. Test touch support on the target mobile hardware before advertising device compatibility. The site, game API, party links and secure WebSockets share that origin. See [Players](Players.md) for joining a party and [Operations](Operations.md) for a separate installation with its own TLS termination.

## Publish from GitHub

1. Sign in as **YKDBontekoe** and review the exact commit on [main](https://github.com/YKDBontekoe/RelicDefenders/commits/main). Check the latest CI result and any migration or host configuration changes.
2. Open [Deploy Relic Defenders](https://github.com/YKDBontekoe/RelicDefenders/actions/workflows/deploy.yml), choose **Run workflow**, select **main** and run it. There are no host, image or shell inputs.
3. After the quality job passes, open the run. Select **Review deployments**, check **production**, verify the commit again and select **Approve and deploy**. The account that launched the workflow can approve it.
4. Wait for the public verification step. Launch a guest from the [game page](https://relicdefenders.ykdbonte.dev/), enter headquarters and start a private mission. New versions may require a browser reload.

For a new attempt dispatch the workflow again from the current `main`. A GitHub rerun is deliberately ineligible. A pushed change after dispatch makes a queued older commit ineligible at the head checks. Cancelling a job after the server has accepted it can leave an installation running. Check server status before starting another run.

The deployment job generates the [display version and patch notes](CI.md#versioning-and-patch-notes) from the reviewed checkout. Public verification compares the version in the client manifest with the server and the expected CI version. The release gate continues to use the full commit ID and image digest. The additive player acknowledgment column is created during the usual database migration.

## Who can deploy

- [deploy.yml](../.github/workflows/deploy.yml) uses manual `workflow_dispatch`. Pushes to `main` and pull requests run [quality.yml](../.github/workflows/quality.yml) with read-only repository access. The dispatch checks the repository ID, owner ID, actor ID, login, initiating and triggering actors, main branch and first attempt. The [GitHub context reference](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts) describes the two actors.
- In **Settings → Environments → production**, the only reviewer is `YKDBontekoe`. Allow the owner to approve their own run, disable administrator bypass, and allow only the named branch `main`. No tag pattern is allowed. Check the [environment settings](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) after a repository transfer or administrator change. GitHub may allow writers to request a run. Their jobs cannot pass the production gates.
- Only the approved job gets package write and identity token permissions. It checks the current head of `main`, pushes a Linux AMD64 image to `ghcr.io/ykdbontekoe/relicdefenders` and sends its digest with a short-lived [GitHub Actions OIDC identity](https://docs.github.com/en/actions/reference/security/oidc). There is no SSH key, tunnel token, server password or long-lived deploy key in the workflow. The audience binds this request to a specific destination and digest.
- The [loopback listener](../infra/release/listener.py) checks the token using [PyJWT](https://pyjwt.readthedocs.io/en/stable/usage.html) with the GitHub issuer and key set, fixed algorithm, expiration and freshness. It requires the main workflow, production environment, hosted runner, owner and repository identities. It independently checks the in-progress run, both actors and commit on GitHub. It refuses already accepted run numbers and serializes installations. Keep `.release-run` when restarting the host.
- The image is publicly readable. The installer uses a dedicated empty Docker configuration to pull the approved digest. Compose uses the local image. Keep the installation directory private and leave the server’s shared registry login untouched. Limit shell and Docker access on the host. A host administrator can directly change the installation. Protect the GitHub account, default branch, reviewer configuration, server and DNS separately. An owner-approved production workflow runs trusted code from the reviewed commit.

## What changes during rollout

Cloudflare terminates HTTPS. A dedicated outbound tunnel sends the exact `/_release` path to `127.0.0.1:18087` and normal traffic to Caddy at `127.0.0.1:18086`. The listener accepts a signed POST. A run-specific status request exposes only completion status. Plain GET requests to `/_release`, `/metrics`, `/ready` and `/live` return 404 from outside. PostgreSQL, Redis and the game server have no published ports. The public stack uses Compose project `relicdefenders` with [the production override](../infra/release/host.yaml).

[apply.sh](../infra/release/apply.sh) pulls the approved digest, checks the revision label and hashes the packaged assets in a read-only container without network access before touching admissions. The first run initializes private database volumes. On later changes the server blocks new parties, mission travel and profile or market edits. A live run can finish all waves and disconnected players can reclaim their seats. Headquarters, pre-combat lobbies and finished parties get a 60-second countdown. The server waits for saves and closes those rooms through normal teardown. Held rewards can still block replacement after a room disappears.

Inspect the release service journal for five-second JSON samples. The installer requires draining=1 and zero rooms, players, pending, held and unwritten settlements and in-flight vault writes, both before and after the backup. A 45-minute drain timeout logs the blocking counts, keeps the old image and requests admission recovery. A timeout does not establish why a specific earlier release failed. Never force a swap to clear these counters.

The installer takes a PostgreSQL custom-format dump and checks its contents list before replacing the game. It runs the new client and server from one image, waits for health, and verifies the commit, protocol, shared content and every served file against the manifest. Only after these checks is `.production/current` replaced. The prior successful image and commit are recorded in `.production/previous`. An identical image that is already healthy is a no-op.

The workflow polls for the exact run's completion, then verifies [the API](https://relicdefenders.ykdbonte.dev/api/release), the [manifest](https://relicdefenders.ykdbonte.dev/release-manifest.json), HTML, entry bundle, audio and private route exclusions. Keep Cloudflare HTML modification and forced caching off for this host. Let immutable `/assets/` chunks and sounds cache. Revalidate unversioned assets and HTML. Never cache API or release responses.

## Host preparation and maintenance

These steps apply to initial provisioning or a reviewed change to the trusted host scripts. Routine game updates use GitHub. The workflow never installs new host scripts on its own.

### Upgrade an existing receiver

1. After review and merge, wait for the installer to be idle. Save the previous trusted scripts. Install the matching `infra/release/apply.sh`, `check.mjs`, `host.yaml` and `test_listener.py` from the reviewed revision as a set using the private directory below. Preserve the environment, receiver state, backups and volumes. Run the isolated policy tests and ShellCheck. The unchanged listener invokes the script per release. Do not recreate the running game to install these files.
2. Use the normal owner-approved dispatch. The first drain still runs on the previous server, using its guarded SIGUSR2 fallback. Schedule a quiet window and ask players to leave headquarters. Existing clients cannot display a banner until they load the upgraded game. If the attempt times out, check the journal and previous build before retrying.
3. The override mounts only `.production/admission` read-only. The installer atomically publishes a state and revision there. The replacement accepts dependency probes during validation but rejects player access until the host checks pass and it sees its own open revision. Confirm `/api/release` reports the expected build, `healthy: true` and `maintenance: "open"`. The **next** release uses the managed drain and resume path. Keep the matching installer and override together thereafter. A missing gate on startup leaves admissions closed. Investigate host mount permissions and the validated current revision before recovery.
4. Time the drain from the first request to the `drained` event. The separate `replacement_validated` duration includes startup and verification. Measure user-visible API interruption with a separate availability probe. Active missions can extend drain time. Keep public receipts limited to run status.

### Provisioning

Use a Linux AMD64 Docker host with Compose supporting `!override` and `!reset`, systemd user services with lingering, `cloudflared`, Python 3.12 or newer with venv, Bash, curl, jq, OpenSSL and flock. The user needs Docker access. Verify the Cloudflare zone, anonymous pull access to the public game package on GitHub Container Registry, outbound HTTPS and the host clock. Keep existing application tunnels, ports and volumes separate.

On the deployment host create a private directory at `~/stacks/relicdefenders`. Copy the following files from the reviewed checkout without copying private data or a development environment.

```sh
ssh game-host 'umask 077; mkdir -p "$HOME/stacks/relicdefenders"'
COPYFILE_DISABLE=1 tar -cf - infra/compose.yaml infra/audit.sql infra/postgres-init.sql infra/release infra/monitoring |
  ssh game-host 'umask 077; cd "$HOME/stacks/relicdefenders" && tar -xf -'
```

Replace `game-host` with the operator's verified SSH alias. On the host, prepare the isolated Python environment. Run policy tests before installing the service.

```sh
cd "$HOME/stacks/relicdefenders"
umask 077
python3 -m venv .receiver
.receiver/bin/pip install --only-binary=:all: --require-hashes -r infra/release/requirements.txt
.receiver/bin/python -I -B infra/release/test_listener.py
```

On systems without pip bootstrap support, `python3 -m venv --without-pip .receiver` followed by `uv pip install --python .receiver/bin/python --only-binary=:all: --require-hashes -r infra/release/requirements.txt` installs the same wheels. An offline host can receive a verified set of wheels installed into that environment's matching Linux Python site-packages directory. Keep dependencies within the dedicated environment.

Use `cloudflared tunnel login` only when the host lacks the authorized certificate. Create a dedicated [locally managed tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/local-management/configuration-file/) only once. Skip creation and routing when reusing the existing tunnel and record.

```sh
cloudflared tunnel create --credentials-file "$HOME/.cloudflared/relicdefenders.json" relicdefenders
bash infra/release/bootstrap.sh
tunnel=$(jq -er .TunnelID "$HOME/.cloudflared/relicdefenders.json")
cloudflared tunnel --config "$HOME/.cloudflared/relicdefenders.yml" route dns "$tunnel" relicdefenders.ykdbonte.dev
```

Check the tunnel ID in the command output. Always specify the game configuration and tunnel ID to avoid using a host-wide default. If a record already exists, confirm ownership and destination before changing it. The bootstrap makes the three public SQL and Caddy bind mounts readable for their container users. It creates private, independent secrets if `.env` is absent. Back up that file securely and preserve the original credentials when restoring volumes. Regenerating a password in the environment does not rotate existing database roles.

After a trusted host update, run the tests and bootstrap again. When no rollout is underway, restart `relicdefenders-release.service` if the receiver changed. Restart `relicdefenders-tunnel.service` only for a route or tunnel configuration change during an approved maintenance window. Restarting the tunnel interrupts live sockets.

## Accounts across a release

The username and passkey release adds Better Auth columns and a passkey table. The application migrates them on start. Preserve the PostgreSQL data, `AUTH_SECRET`, hostname, HTTPS origin and cookie settings to retain guest sessions. No SMTP credentials are required. The initial public installation had guest sign-in only. If upgrading a separate installation that previously issued email logins, arrange usernames for those credential accounts in a tested migration first. Existing anonymous guests can upgrade in the original browser.

The public `/api/release` response should show `username: true` and `passkey: true` on the canonical HTTPS origin. Verify a controlled account through its device prompt. Keep recovery codes, QR images, cookies and login details out of operational logs. The repeatable [account tests](CodeQuality.md#browser-checks-for-accounts-and-parties) run in a disposable local installation.

## Campaign rollout

The expanded maps change the shared content revision. Release both peers together through the approved workflow. The new server checks completion against existing Campaign best times in each realm. No backfill or reset is necessary. A successful old run on a later map opens that chapter and the following one even with earlier gaps. Guests must keep their original site data or link their save before switching browsers.

On the test server, run `npm run test:campaign` before release to exercise a first victory, the second chapter and the first region's Boss hunt after a reload. Use `npm run test:raid` for the eight-player path. Both scenarios create disposable profiles locally. Keep test rewards and simulated groups off production. On the public site, confirm that a returning player sees the expected chapter, then inspect the release and save counters below.

## Open World rollout

The [official host](../infra/release/host.yaml) opens Rowan’s route for Eternal by default. Older hosts that receive only the game image may omit the switch entirely. In that case the [server](../apps/server/config.ts) enables travel in development and at the exact production origin `https://relicdefenders.ykdbonte.dev`. The [standalone Compose template](../infra/compose.yaml) defaults to closed. Set `OPEN_WORLD=1` in the private host environment to opt in or `OPEN_WORLD=0` to close the route. Release the built client and server together through the review, drain and backup steps. The game applies [migration 0005](../packages/db/migrations/0005_frontier.sql) at startup even if the route stays closed.

On Linux with Docker Compose v2, run `node infra/check-open-world.mjs` to [check both templates](../infra/check-open-world.mjs) with disposable settings. Check `openWorld` on `/api/release` against the intended setting. Exercise the [local scenarios](Frontier.md#local-playthroughs) with disposable data before enabling the route. An enabled process resumes interrupted sieges, including battles whose owners are offline. Disabling the route leaves checkpoints in storage until the next enabled startup. Keep that data across a rollback.

## Check health and recover

Run the following on the host in `~/stacks/relicdefenders`. Run the final block only after the first successful release.

```sh
systemctl --user is-active relicdefenders-{release,tunnel}.service
journalctl --user-unit=relicdefenders-release.service -n 40 --no-pager -o cat
docker compose ls --filter name=relicdefenders
curl -fsS http://127.0.0.1:18086/api/release
```

```sh
read -r RELIC_IMAGE commit < .production/current
export RELIC_IMAGE
dc() {
  docker compose --project-name relicdefenders --env-file .env \
    -f infra/compose.yaml -f infra/release/host.yaml "$@"
}
dc ps
dc exec -T game node --input-type=module < infra/release/check.mjs
dc exec -T game node -e 'fetch("http://127.0.0.1:4210/metrics").then(r=>r.text()).then(console.log)'
```

For the optional [monitoring stack](Operations.md#monitoring), keep the reviewed `infra/monitoring` directory and Compose file together on the host. A private extraction can leave configuration unreadable by the in-container users. The following commands apply only to the public monitoring configuration and four private services. Use the `dc` function above after a successful release, outside an active rollout.

```sh
find infra/monitoring -type d -exec chmod 755 {} +
find infra/monitoring -type f -exec chmod 644 {} +
dc --profile observability config --quiet
dc --profile observability up -d --no-deps --no-build prometheus loki tempo grafana
dc --profile observability exec -T prometheus promtool check config /etc/prometheus/prometheus.yml
```

Set `RELIC_TELEMETRY_EXPORT=true` in the host's private `.env` before the next approved image release. The replacement game picks up the setting during normal drain and validation. Keep the existing Grafana password and key. Allow two scrapes after the replacement. On a host with Node.js 24, run `node --env-file=.env infra/monitoring/check.mjs`. Otherwise check the private sources through Grafana. Access Grafana through a loopback tunnel and leave the public tunnel routes unchanged. Preserve all collector volumes and keep their updates separate from game replacements.

From a clean checkout with Node.js, run `node infra/release/verify.mjs COMMIT_SHA` with the deployed 40-character commit. For an explicit player smoke test with installed Chrome use the command below. It creates one ordinary guest in production. Keep test output private. The full integration and load suites belong on disposable local servers.

```sh
GAME_URL=https://relicdefenders.ykdbonte.dev OUTPUT=.artifacts/public node --import tsx tests/browser.release.ts
```

| Symptom                | Check                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Job skipped or waiting | Use a fresh manual dispatch as the owner on main. Check the environment reviewer and branch.                                                                                    |
| 403 or 409 on release  | Check the run, current main, clock, active installation, previous run number and server journal. Send no tokens to logs.                                                        |
| Image pull failed      | Check that the package allows anonymous pulls, the approved digest exists, disk space is sufficient and `.production/public-pull` contains no login configuration.              |
| Tunnel error or 502    | Check the dedicated route, both services and gateway health. A new gateway has no game before the initial installation.                                                         |
| Mismatched release     | Compare the local gateway and public manifest. Check stale caches and HTML transformations. Keep the affected commit and hashes for diagnosis.                                  |
| Drain timeout          | Check active parties, reward counts and database health. Let active sessions finish. Resolve held rewards using [the recovery guide](Operations.md#recovering-pending-rewards). |

A failed replacement attempts to restore the previous image and resume admissions. On the first installation there is no previous version. Public verification failures after the host has committed a release need operator review. For a known-bad game change, revert the affected source on main and publish a fresh approved release. Confirm compatibility with every applied migration and pending reward. Never restore an old database merely to revert application code.

Host dumps under `.production/backup` contain private player data. They are local, access-restricted PostgreSQL dumps, without application secrets or a separately encrypted off-host copy. Plan independent encrypted backups, retention, disk alerts and a tested restore to an isolated database. Check restored balances, escrow, receipts and pending rewards before any deliberate cutover. Protect the session secret and registry access separately. Only enable social providers or an ICE service after configuring them for the production origin and testing them.
