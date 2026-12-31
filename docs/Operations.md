# Operating Relic Defenders

For **relicdefenders.ykdbonte.dev**, use [the owner deployment runbook](Deploy.md). That stack uses a dedicated tunnel and a single game image. Its volumes, credentials, ports and upgrade path are separate from this standalone installation.

The self-hosted build runs one authoritative game process, a static file server, a TLS gateway, PostgreSQL and Redis on one Docker Compose host. The optional observability profile adds Prometheus, Grafana, Loki and Tempo. No public deployment, cloud account or monitoring subscription is required to run it locally.

## Before first use

Use Docker with Compose v2 or newer, Bash, OpenSSL and GnuPG. Keep enough disk for two versions of the game images, persistent database growth, an encrypted snapshot and recovery space. The recovery drill also needs space in memory for a temporary PostgreSQL cluster. Check available resources before an upgrade.

Run commands from the repository root. The root Compose file is for development. The hosted stack uses `infra/compose.yaml`, project `relic-hosted` and separate volumes. Use the wrapper consistently. It reads `.data/hosted.env` unless `RELIC_CONFIG` points to a different file.

```sh
infra/ops.sh init
infra/ops.sh --profile observability config --quiet
infra/ops.sh build game web
infra/ops.sh up -d --wait --no-build
infra/ops.sh status
infra/ops.sh verify
```

Initialization creates a private configuration file and refuses to replace it. The application role owns the game database without PostgreSQL administrative privileges. The administrator, application, Redis, session and dashboard secrets are independent. Anyone with Docker administrator access can inspect environment settings. Keep the environment file and the backup decryption key in separate protected locations. Avoid publishing expanded Compose configuration or private volumes.

The default gateway binds only to loopback. The game opens at `https://localhost:48443`. Caddy issues a local certificate for this test host. To validate HTTPS without changing system trust, export only the public CA certificate and trust it for the individual command.

```sh
infra/ops.sh exec -T gateway cat /data/caddy/pki/authorities/local/root.crt > .data/hosted-ca.crt
curl --cacert .data/hosted-ca.crt https://localhost:48443/api/release
```

A two-player integration test can exercise this local deployment. It creates real test accounts in the selected database. Use it on a disposable project with the Node dependencies installed.

```sh
NODE_EXTRA_CA_CERTS="$PWD/.data/hosted-ca.crt" TEST_ORIGIN=https://localhost:48443 node --import tsx tests/network.ts
```

## Publish an approved host

1. Give the operator a domain with the correct DNS records. Set `RELIC_HOST` to its hostname and `RELIC_ORIGIN` to the canonical HTTPS origin without a trailing slash. Set the published HTTP and HTTPS ports to 80 and 443 for standard issuance. Choose the intended interface in `RELIC_BIND` and explicitly allow those TCP ports through the firewall. Preserve the Caddy data volume for certificate renewal.
2. Keep the database, Redis, game, administration and monitoring endpoints private. The gateway forwards same-origin API requests and WebSocket upgrades. Public requests for `/live`, `/ready` and `/metrics` return 404. Use `infra/ops.sh status` for service checks.
3. Username registration and guest linking work with the game database alone. Keep `RELIC_ORIGIN` stable. The server binds passkeys to that hostname and verifies the configured origin. For the local development server use `http://localhost:4210`. Numeric loopback addresses can still use password sign-in. For Google or Discord, configure the corresponding client ID and secret. Register `https://HOST/api/auth/callback/google` or `https://HOST/api/auth/callback/discord` with that provider. Test from the final HTTPS origin before announcing sign-in. Guests can play without a provider. Set `ICE_URL` only for a public client-safe voice discovery endpoint.
4. Save the original session secret in the operator’s secret manager. Changing credentials in the environment does not alter passwords already stored in existing PostgreSQL and Grafana volumes. Rotate those credentials in the relevant services before replacing a stored value.
5. Give each release a unique `RELIC_TAG`. Preserve the source revision, lockfile, both image IDs, migration files and recovery scripts for every supported release. Run `infra/ops.sh verify` after startup. It compares the release manifest in both images against the game content revision and protocol, downloads the static files internally and checks their sizes, hashes and cache policy.

The gateway serves immutable versioned chunks and sounds under `/assets/`. Other resources, including `/release-manifest.json` and the page itself, are revalidated. At [room admission](../apps/server/routes/game.ts) the server checks the protocol and gameplay content revision. Use the manifest check above to catch mismatched static files.

### Check availability

Read the HTTP statuses and response bodies printed by `infra/ops.sh status`. The [private probes](../apps/server/health.ts) answer different questions.

- `/live` confirms the HTTP process responds.
- `/ready` returns 503 during startup, drain or dependency failure. Check Redis readiness, PostgreSQL connectivity and Redis ping. Requests share a dependency probe until one second after it completes.
- `/metrics` remains available during drain. Check `relic_draining`, rooms, players, writes and all three settlement gauges before stopping the game.

Both Caddy health checks contact loopback directly. On hosts that inject HTTP proxy settings, keep the Compose `NO_PROXY` and `no_proxy` lists limited to loopback and the named internal services. A proxy rejection can otherwise leave healthy local services unavailable.

Check `/api/release` through the public origin too. A managed candidate can pass readiness while reporting `maintenance: validating` and `healthy: false`. Follow [the managed release procedure](Deploy.md) for that stack. It uses a release gate and ignores the standalone drain signal.

## Monitoring

Enable the optional profile on a new installation or during a drained upgrade. Set `RELIC_TELEMETRY_EXPORT=true` in the private hosted environment before starting the game. This enables centralized log and trace delivery plus the background merchant audit. The default is off. Leave it off when running the game without collectors. The private scrape and bounded browser reports work in either mode.

```sh
infra/ops.sh --profile observability config --quiet
infra/ops.sh --profile observability up -d --wait --no-build
infra/ops.sh --profile observability exec -T prometheus promtool check config /etc/prometheus/prometheus.yml
node --env-file=.data/hosted.env infra/monitoring/check.mjs
```

Open Grafana at `http://127.0.0.1:43000` and sign in as `operator` using the generated Grafana password. Prometheus runs at `http://127.0.0.1:49090`. Both ports bind only to loopback. Use a private tunnel when administering a remote host. The game, Loki and Tempo have no published ports. The ingest services trust the internal monitoring bridge, so keep unrelated containers off it. Anonymous Grafana access and self-registration are disabled.

The [smoke check](../infra/monitoring/check.mjs) uses local Node and the configured operator password. It verifies anonymous access is refused, all three data sources are healthy and every provisioned panel query runs. Allow at least two scrape intervals after startup. For a different configuration, pass the matching private file to `--env-file`. To edit the eight dashboards, update [their definitions](../infra/monitoring/dashboards.mjs), regenerate with `node infra/monitoring/dashboards.mjs`, and commit the [provisioned JSON](../infra/monitoring/grafana/dashboards). Use `--check` to check for drift. Grafana reads these files on startup and periodically afterwards. Local UI edits are disabled for the provisioned copies.

### Investigate a game

| Dashboard                     | Where to start                                                                                                                                                               |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| System Overview               | Check reachability, drain state, connected players, held seats and active matches. Compare CPU, memory, client frame rate and outstanding writes.                            |
| Server Performance            | Compare p95 and p99 step latency to 33.3 ms. Inspect combat, spawn, AI, navigation, garbage collection, database and API timings. Navigation is included in AI time.         |
| Client Performance            | Check FPS and frame-time distributions by browser and effects quality. Inspect sample logs for scale, resolution and available heap data.                                    |
| Network Performance           | Compare round trips, jitter, message processing, application bytes, disconnects, reconnects and invalid baselines. Initial synchronization requests also count as refreshes. |
| Errors and Exceptions         | Expand redacted records, copy a session alias or trace ID into the filter, and follow **Trace in Tempo** for a sampled or failed API request.                                |
| Match Diagnostics             | Copy a match UUID from the timeline. Use it to isolate wave progression, participation, bandwidth, tower counts and tick spikes. A party can span several matches.           |
| Gameplay and Economy          | Compare map and difficulty starts, outcomes, defense use, equipment and currency flows. Check merchant rarity, curses, purchases, failures, retention and buyback value.     |
| Open World and Castle Defense | Review [field activity](../apps/server/observability/castles.ts), challenge choices, defense contributions, resources, lost structures and outcomes by owner presence.       |

Match starts count the first combat step. A map visit counts once when combat begins in each region, including later stages of a route. Live floor counts include disconnected seats reserved for a reconnect. Match duration uses simulation time through the end of combat, including later preparations. Victory is counted once when post-match collection opens. Leaving an unfinished battle records an aborted run. Summaries distinguish active sockets from disconnected seats held for reconnects. Player-to-player transfers are excluded from progression currency flows. Merchant retention compares inventory across all locations with all committed purchases. Sold items and other removals are separate. A read-only audit refreshes these lifetime counts every 15 minutes under a two-second database timeout. Check the audit age if it falls behind.

The field runs once across all parties. Its once-per-second census includes the union of chunks around connected explorers and active sieges, resident castles and ruins, enemies and defenses in combat. Navigation measures target and path selection on the sampled tick. Traffic, browser and memory panels in this dashboard cover the whole game. A browser reports the latest draw count it sampled during its interval.

Castle results use one observation per committed, unique settlement. The mean starting investment includes settled castles that fell. Owner net subtracts repair and rebuilding payments made during the battle. Lost value shows the original spend on destroyed pieces, including the rest of the castle when the core falls. The player paid that gold when building. The server never charges it again on defeat. Resource flow totals include helpers and distinguish construction, repairs, production, rebuilding, salvage and relocation. Materials share one bucket. The away share counts owners disconnected at the end of a siege. It cannot distinguish an interrupted connection from a deliberate departure and has no effect on land ownership.

### Data collection and retention

- The [browser](../apps/client/telemetry.ts) sends best-effort, same-origin JSON every 20 seconds and at page exit. Each tab counts all visible submitted frames, marks intervals over 50 ms, samples at most 32 frame times and includes at most 16 asset timings and 16 pings. Jitter is the absolute change between consecutive round trips. Browsers without heap information omit it. Errors are grouped by category. The [ingest route](../apps/server/routes/telemetry.ts) rejects unknown fields, oversized bodies and out-of-range values. Its 4 KiB limit applies before validation. Limits are 60 requests per IP per minute, then six valid reports per authenticated alias per minute or per IP before login. Browser data is advisory and never changes gameplay or rewards.
- The [private metrics](../apps/server/observability/measurements.ts) use fixed event names, graphics enums and finite catalogs. Numbered Rifts share one difficulty label. Match UUIDs, room IDs and per-process pseudonyms appear only in diagnostics. Browser stack frames are numeric locations. Server stacks keep project-relative source locations. No raw user agent, error text, account identifier, auth material, asset URL, query parameters, SQL or chat enters the reports.
- The game records timings for all API requests and database queries. It [samples](../apps/server/observability/tracing.ts) about 5% of API traces, retains failed 5xx spans, and returns a server-issued W3C trace header. The browser echoes only sampled or failed timings. Forged links are discarded. The exporter speaks OpenTelemetry Protocol over HTTP directly to [Tempo](../infra/monitoring/tempo.yaml). Combat stage timing covers one in 17 steps, while entity totals read existing snapshots. [Loki](../infra/monitoring/loki.yaml) receives lifecycle changes, connection events, errors and ten-second match summaries. Debug samples stay off stdout unless `RELIC_DEBUG=true`.
- Prometheus retains up to 15 days or 500 MB, whichever limit is reached first. Loki expires logs after seven days with a compaction and deletion delay. Tempo retains traces for 72 hours. Each collector and Grafana has its own persistent named volume. Monitor volume growth and host free space separately. Preserve Grafana data and `RELIC_GRAFANA_KEY` together during migration. Do not remove volumes during updates. These telemetry volumes are separate from the game database backup.
- The [export queues](../apps/server/observability/exporter.ts) hold at most 512 log events and 512 spans each. Requests time out after 1.5 seconds, and failures discard a batch. If `relic_export_drops_total` increases, inspect `infra/ops.sh --profile observability logs --tail 100 loki tempo grafana`, free space, internal DNS and volume permissions. With restrictive checkout permissions, ensure container service users can read the monitoring configuration files and directories. Never broaden access to private environment files. A monitoring outage may leave gaps. No game tick, purchase or settlement waits for these collectors.

Prometheus checks for failed scrapes, sustained tick overruns, settlement retries, unwritten or held rewards, collector loss, database errors, repeated invalid baselines and long maintenance windows. The rules appear in its Alerts view. The [bundled configuration](../infra/monitoring/prometheus.yml) has no notification route. Configure Alertmanager and a receiver separately and test delivery before relying on alerts. Scraping continues during a drain. A healthy scrape does not imply the server is accepting new rooms.

The [rolling p50, p95 and p99 values](../apps/server/metrics.ts) cover up to 3,600 simulation steps and 500 successful reward settlements. The `relic_write_*` timings include queueing and retries for those settlements. Use `relic_query_ms` histograms for database calls. One step at 30 Hz has a 33.3 ms budget. Inspect dropped steps, retry count, resident memory, private database health and free disk before increasing load. The number of players a host can sustain depends on its measured workload.

### Server diagnostics

Read the game process's JSON lines with `infra/ops.sh logs --tail 100 game`. Each line includes UTC time, level and a fixed event name. An `http_error` or `auth_error` carries a server-generated request ID and HTTP status. Room lifecycle and delivery errors carry a server-issued room ID. Failed settlement attempts distinguish `journal_deferred` from `apply_deferred` and include a recognized database or connection code when available. Do not add request bodies, account identifiers, player names, session material, URLs, SQL or exception messages to these events. Keep room IDs and operational logs private.

The [health handlers](../apps/server/health.ts) serve private aggregate metrics. The [alert rules](../infra/monitoring/rules.yml) evaluate every 15 seconds. Treat the initial thresholds as investigation triggers and review them against measured normal traffic.

| Signal                                                                                           | What to check                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `relic_http_server_errors_total`, `relic_http_client_errors_total`                               | Investigate more than five 5xx responses in five minutes while outside drain. The rule must hold for one minute. Counts include readiness failures. Aggregate 4xx responses have no separate alert.                                         |
| `relic_sign_in_failures_total`, `relic_http_rate_limits_total`, `relic_socket_rate_limits_total` | Over five minutes the rules flag more than 20 failed sign-in responses or more than 50 HTTP 429s and per-channel rejections combined. Check provider health and origin settings. Throttling and server errors can count as failed sign-ins. |
| `relic_pool_wait_p95_ms`, `relic_pool_waiting`                                                   | The last 500 connection acquisitions include queueing, connection setup and timeouts. A growing queue alongside slow checkouts suggests contention. Check locks and PostgreSQL availability before raising connection limits.               |
| `relic_event_loop_delay_p99_ms`                                                                  | Node samples every 10 ms and reports the last 15-second window. Compare sustained delay with dropped steps, tick time, CPU and memory.                                                                                                      |
| `relic_disk_available_bytes`, `relic_disk_total_bytes`                                           | The rule fires below 10% free for five minutes on the game working filesystem. Missing samples cannot trigger it. Monitor PostgreSQL volumes, host filesystems and backup storage separately.                                               |

A fatal `uncaught_exception` or `unhandled_rejection` initiates one shutdown and a nonzero exit. The server stops admitting new parties, closes the outbox and rooms, finishes settlement work and releases Redis and PostgreSQL. A failed stage still allows later cleanup. The process has a 110-second fallback deadline inside the 120-second Compose grace period. After `shutdown_error` or `shutdown_timeout`, check the recovery gauges and journal before resuming admission. A host failure before the journal write can still lose an unconfirmed reward.

## Social sessions and live balances

The server holds dropped seats for 75 seconds by default. Set `RECONNECT_GRACE_SECONDS` in the deployment environment to adjust that window. Private invitations rotate every 30 minutes and when the party leader changes. Players already holding a seat can reconnect after a link expires. The server verifies their account and realm again.

Set `READY_COUNTDOWN_SECONDS` on the game server to a whole number from 1 through 300. The default is 45. Restart through the normal drain procedure to change it. This timer begins with the first ready vote in preparation or after a victory. With no votes the party can wait indefinitely. During maintenance, a separate 60-second closure notice applies after victory. Pending saves must clear before shutdown.

Profile replies and private room updates include the newest timeline and older report summaries. The archive uses `GET /api/report?realm=eternal&run=RUN_UUID` to read one retained timeline. It derives the player from the signed-in session and checks the requested realm. Responses use `Cache-Control: no-store`. This projection never rewrites saved records.

The game checks committed profile events every half second. It loads a newer profile only for its owner and delivers it through that player's private stream. Menu users reconcile their own revision on the next social poll. The room also reloads the profile when a player rejoins. Outbid refunds and sale proceeds follow the same path. A maintenance pass every minute settles unattended auctions and expired trades, removes direct messages after 30 days and clears published outbox entries after seven days. Receipts and ledger entries are retained.

If `relic_outbox_lag_ms` stays high or `relic_outbox_failures` increases, inspect PostgreSQL connectivity and lock contention. Use `SELECT count(*), min(created_at) FROM game_outbox WHERE published_at IS NULL` to check the backlog without reading private records. The [dispatcher](../apps/server/outbox.ts) retries failed handoffs. Publication can mean the seat was already current or absent. It does not confirm browser receipt. Check `relic_delivery_failures` and reconcile from the saved profile on reconnect. Delivery retries never grant or charge currency again. A rise in `relic_maintenance_failures` means a sweep failed and the next scheduled pass will retry it.

`relic_congested_updates` counts room updates withheld from viewers whose sockets had not drained. A rise with few affected players points to their connections. A rise across all rooms points to the server's outbound bandwidth.

### Verify player saves before deployment

After building the client, run `npm run test:collection` with local PostgreSQL, Redis and WebGPU-enabled Chrome. The runner serves the build on a private loopback port and discards its temporary database and browser profiles. Two guest saves use starter resources to exercise an auction and payout, a revised trade requiring fresh consent, and private headquarters visits. The scenario also checks egg purchases, pet gear, crafting, vault transfers, a decorated fortress after reload, and separation of Eternal and Seasonal inventories and markets.

The final section submits one deterministic test checkpoint twice through the normal server-side reward path. It checks that the account receives one set of test drops and then uses the browser to equip all sixteen slots, activate a six-piece set, specialize a level-ten rune and complete the remaining blacksmith recipes. This section tests persistence and control flows with known rewards. It does not establish how long it takes to acquire those drops in play. Seasonal rollover and interrupted database recovery have separate database tests.

## Recovering pending rewards

The additive `0001_pending_rewards` migration creates a private PostgreSQL journal. Every entry carries the original reward, player, realm, season, run and checkpoint. New entries also preserve the gameplay content revision in the stored roll, run configuration and player history. Existing records remain readable without that field. The server applies entries in order per player and realm. Removing the journal entry, crediting items and balances, and recording the receipt share one transaction. A restart automatically replays remaining entries. Existing account and item IDs stay unchanged.

1. Run `infra/ops.sh status`. Watch all three [settlement gauges](../apps/server/settlements.ts) together. Deferred entries move from `relic_settlements_pending` to `relic_settlements_held`, so pending can reach zero while recovery is still needed. The `relic_settlements_unwritten` gauge counts entries still awaiting a successful PostgreSQL write. If it stays above zero, drain admissions and restore database connectivity and free disk **before stopping the game**. The server retries these writes. A host failure before the journal write can lose an unconfirmed reward.
2. A held entry can still be unwritten. A `journal_deferred` event means the journal write was unconfirmed. An `apply_deferred` event means application failed after staging. Transient errors retry after a delay. A persistent validation error pauses new missions for the affected player and realm. In a private database session, check `SELECT realm, count(*), min(created_at) FROM pending_rewards GROUP BY realm`. Keep raw reward payloads, identifiers and connection strings out of shared logs.
3. If an entry stays held, review the server's error code and the deployed schema and content revisions. Retain an encrypted backup. After restoring compatible code or fixing the underlying storage fault, restart the drained game to replay journaled entries and verify the gauges return to zero. Do not delete the journal, grant items manually or roll back to a game version that cannot replay the outstanding entries. Seasonal rollover refuses unresolved seasonal rewards.

## Backup and recovery

The local PostgreSQL 17 recovery check used two disposable databases on one host. A 51,691-byte custom-format dump restored two synthetic accounts, one market listing, one direct trade, a completed seasonal transfer and one pending protected drop. The recovery worker ran twice and credited the drop once. This verifies database recovery at fixture scale. An off-host drill with a representative backup and measured recovery time is still required before public deployment. Validate the final HTTPS origin, provider callbacks and device-based passkey sign-in separately.

Prepare an encryption key on a separate recovery machine and import only the public key on the game host. Verify its full fingerprint independently. Keep the protected private key available to the recovery operator. Store the generated environment file, image tags and release artifacts separately. An encrypted game archive contains PostgreSQL and the asset manifest, including private player and authentication data. It does not contain application secrets or copies of the game images.

Use a restricted, existing directory on an approved off-host mount. A failed transfer leaves an encrypted file ending in `.partial` which must be excluded from retention and recovery selection.

```sh
infra/ops.sh backup /mnt/relic-backups "$RELIC_BACKUP_FINGERPRINT"
```

For unattended operation, configure the host scheduler under an account allowed to use the chosen Docker project and public keyring. A daily 02:15 UTC example follows. The mount check prevents accidentally filling the local disk if the remote share disappears. Adapt the mount path, time zone and account to the host. Monitor the exit code and the age of the last successful file.

```cron
15 2 * * * /usr/bin/mountpoint -q /mnt/relic-backups && /srv/relic/infra/ops.sh backup /mnt/relic-backups "$RELIC_BACKUP_FINGERPRINT"
```

Choose the schedule based on tolerated data loss, and retain multiple independently recoverable copies. Run a drill before upgrades and on a regular schedule on the recovery machine.

```sh
infra/ops.sh drill /mnt/relic-backups/relic-EXAMPLE.gpg
```

The drill runs a new network-isolated PostgreSQL instance in temporary storage and discards it afterwards. Increase `RELIC_DRILL_SIZE` from its 512 MiB default to accommodate larger backups. The backup process uses one repeatable-read snapshot for both the audit and the custom-format dump. Recovery verifies balances against ledger entries, item ownership and sockets in both directions, companions, market and direct-trade escrow, closed seasonal memberships, pending settlement identities and protected drops, checkpoint receipts and drop claims. It compares row counts against the source and reports the release revision, manifest size and elapsed time. Record the measured recovery time and oldest tolerable snapshot with the operator.

To retain a recovery copy, run the following command only on a trusted backup. It verifies decryption, creates a randomly named project and a fresh persistent volume, refuses an existing database, checks the restored snapshot and stops the new PostgreSQL container. No game gateway starts.

```sh
infra/ops.sh recover /mnt/relic-backups/relic-EXAMPLE.gpg
```

Record the printed `relic-recovery-…` project name. Use the same environment file and the original compatible image tag. In a separate shell, select the recovered project and start only the private services.

```sh
export RELIC_PROJECT=relic-recovery-EXAMPLE
export RELIC_TAG=ORIGINAL_RELEASE_TAG
infra/ops.sh up -d --wait --no-build game web
infra/ops.sh status
infra/ops.sh verify
infra/ops.sh exec -T postgres psql -X -U relic_admin -d relic -f /opt/relic-audit.sql
```

Verify controlled-account login, item ownership and settlement history before any cutover. Keep the original data volume intact. After approval, prevent writes on the old host and release its gateway ports before bringing up the recovered gateway. Retain the recovery project name in the operator configuration. New projects have their own certificate volumes.

## Upgrades and rollback

1. Build the new game and web image pair under a new tag. Keep the existing services on their original tag while rooms are running.
2. Run `infra/ops.sh drain`. The standalone app receives SIGUSR2, rejects new room admissions and allows members of existing rooms to reconnect. [Drain](../apps/server/availability.ts) also pauses new `/api/act` and `/api/social` mutations. The `relic_writes` gauge tracks only those requests. Background maintenance and reward settlement can still write. Inspect `infra/ops.sh status` until rooms, players, writes and pending, unwritten and held settlements reach zero. Follow the recovery procedure above for held entries. To cancel, run `infra/ops.sh resume`.
3. Once the drain completes, close client access with `infra/ops.sh stop gateway`. Take a final encrypted backup while game and web are still running. The [backup script](../infra/recovery.sh) reads both manifests. Stop the old game with `infra/ops.sh stop game`, leaving PostgreSQL and Redis running. Verify a recovery drill before migrating.
4. Set `RELIC_TAG` to the new release. Apply Drizzle migrations with `infra/ops.sh run --rm --no-deps game node --import tsx packages/db/migrate.ts`. On startup the game also verifies content and applies pending authentication migrations. Wait for readiness before allowing traffic.
5. Run `infra/ops.sh up -d --wait --no-build game web`, `infra/ops.sh verify` and `infra/ops.sh status`. Then run `infra/ops.sh up -d --wait --no-build gateway`. Validate the public release, login, room admission and a successful checkpoint.
6. Before rolling back, confirm the prior build supports the current SQL schema, [save formats](Persistence.md#evolve-the-data) in both realms and pending reward replay. Builds predating the save guard can overwrite newer data. If compatible, repeat the drain and startup checks with the previous tag for both services. Otherwise restore the pre-upgrade backup to a separate project as above. Reconcile any post-backup writes before switching projects. Never erase the source volume as part of rollback.

To close an approved season, first drain the rooms and make a backup. Run `infra/ops.sh exec -T game node --import tsx packages/db/rollover.ts "First Light" "NEXT SEASON"` with the actual current and new names. Rollover closes escrow, transfers owned progress, records the transfer and resets the seasonal profile in one transaction. Repeating an already completed rollover transfers no additional items. Inspect balances and the Eternal season inbox before reopening admissions.

Closed memberships keep their ledger history with a zero balance until the player enters Seasonal again. The saved-state marker `awaitingEntry` distinguishes those memberships from active saves. Ordinary inspection, a stale social poll or another player's trade invitation cannot activate a closed membership. Skipping a season earns no new starting allowance. Older saves without the marker continue as active profiles.
