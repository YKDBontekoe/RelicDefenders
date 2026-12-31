# Persistence

Use [GameStore](../packages/db/index.ts) for durable game operations. PostgreSQL holds saves, account links, economic history and pending rewards. Redis holds short-lived online presence. A live room can disappear while a reward is pending, so recovery must work without the room, socket or original HTTP request.

## Choose a transaction

[GameStore](../packages/db/index.ts) owns the database handle and migration lock. Use its methods to keep the transaction boundary in one place. [Accounts](../packages/db/accounts.ts) resolve identities. [Profiles](../packages/db/profiles.ts) handle inspection and actions. [Social transactions](../packages/db/social.ts) cover polling and escrow. [Settlement](../packages/db/settlement.ts) stages and applies rewards. [Events](../packages/db/events.ts) handle publishing and maintenance.

Add a member to the [action union](../packages/progression/types.ts), then register its strict schema and station in [validation](../packages/db/validation.ts). The server checks the current resident against this registry. Only salvage is portable among forge operations. For profile changes, register a [handler](../packages/progression/profile.ts) with an ownership selector. Use `on(hero, ...)` to resolve a hero from the authenticated player's roster. Use `on(self, ...)` for the whole profile and check every secondary input in the rule. For [social actions](../packages/db/market.ts), declare the ownership policy in the schema registry. Authorize the peer, trade or listing and lock every affected profile before dispatch. The compiler requires entries in both the registry and the handler table.

## Trace a save

The [schema](../packages/db/schema.ts) splits each profile across several tables. Follow [readProfile and writeProfiles](../packages/db/storage.ts) together when changing a field.

- **Identity.** Better Auth manages login credentials and sessions. `player_identities` maps an authentication ID to a stable `players.id`. A partial unique index allows one active identity per player. The player row holds the public name, friend code, shared cosmetics and last claimed patch sequence.
- **Realm.** `realm_memberships` holds one revision and JSON state per owner and realm. The state contains the season, progression, home, recent records and ordered lists of instance IDs. Reads also combine discoveries across realms. Inventory, currencies and deck membership stay scoped to the selected realm.
- **Instances.** `heroes` carries deck slots. `item_instances` holds gear and runes. An equipped item points to its hero and a socketed rune points to its gear. `companions` records the active hero, if any. Writes validate ownership, slot compatibility and unique attachment before replacing changed rows. A transfer removes conflicting locations on both sides before inserting either side, preserving instance IDs.
- **Balances.** `balances` stores the four wallet currencies and indexed counts for eggs, materials and extracted effects. Reads cross-check those counts against the save. Writes require nonnegative safe integers and add each changed amount and resulting balance to `ledger_entries`. Keep the old profile intact until the writer calculates the differences.

### Link a guest

[Account routes](../apps/server/auth-routes.ts) accept a username independently of the public player name. [The authentication handler](../apps/server/auth.ts) compares the form's guest-link intent with the current session. A missing guest cookie during an intended upgrade must stop registration. Signing in to an existing account from a guest through username or passkey also requires resolving the guest save first.

The provider's linking callback calls `GameStore.link`. The game transaction takes the identity advisory lock, checks both mappings, marks the guest mapping converted and points the new login at the original player. The same completed link can be replayed. A conflicting mapping cannot replace a guest's progress. The callback deletes the old guest sessions after the mapping transaction. Even before deletion, `identify` rejects a converted mapping. Test the transition with [existing guest inventory](../tests/auth.test.ts) and a second browser profile.

### Claim patch notes

The [game route](../apps/server/routes/game.ts) accepts `POST /api/patch-notes` with the current player UUID and build ID in `{ player, build }`. The build must match the server's 40-character lowercase hexadecimal `RELIC_BUILD`. The server reads the sequence exclusively from `RELIC_PATCH`, a decimal integer from 1 through 2,147,483,647. Missing or invalid settings, stale builds and mismatched logins cannot advance the sequence.

[GameStore.claimPatch](../packages/db/accounts.ts) locks the active login mapping and player together. It advances `players.last_patch` only for a newer release. The route returns the previous value in `{ seen }`. The [migration](../packages/db/migrations/0002_player_patch.sql) starts every player at zero. Both realms, all devices and an upgraded guest share this value. Claims leave profile revisions, receipts and the outbox unchanged.

Only the first concurrent request receives a value below the current sequence. If its response is lost, the claim remains committed and a retry skips the automatic display. The [database tests](../tests/progress.postgres.test.ts) exercise competing requests, account changes and rollbacks to older releases.

## Write in a consistent order

Resolve the player from the session. Check the [active resident conversation](../apps/server/stations.ts) for forge, market and Cursed Merchant operations. Parse the action with the [database validators](../packages/db/validation.ts). An item UUID or friend code by itself grants no authority.

Both paths take the shared season advisory lock. The lock protecting the receipt check differs by operation.

- [Profile actions](../packages/db/profiles.ts) lock the player's row before checking `action:<request>` for that owner and realm. Apply [progression rules](../packages/progression/profile.ts) only for an unseen request.
- [Social mutations](../packages/db/social.ts) take the exclusive market lock, reclaim expired escrow and check `social:<actor>:<request>`. For an unseen request, [exchange](../packages/db/market.ts) checks the current trade or listing and identifies the affected players. Lock their rows in ascending UUID order, including any counterparty and displaced bidder, before dispatch.

Write affected profiles, balances, ledger rows, receipts and outbox entries in the same transaction. Pure social changes can journal an operation without advancing the profile revision. A failed transaction rolls back its changes.

The [client](../apps/client/api.ts) retries `/api/act` and `/api/social` once on a transport `TypeError`, preserving the UUID, realm and action. Never reuse that UUID for different input. A replay still has to pass session and station checks. An accepted duplicate skips the original mutation and returns current state, which may have changed since the first response. For example, a social retry can settle unrelated expired escrow.

[Sealed purchases](../packages/progression/merchant.ts) carry a category, band, expected profile revision and price. After locking the owner, the server rechecks the quote, gold and bag space. It draws the outcome and commits the bound item, the original price, curse IDs, the optional `lastUnseal` pointer and the gold ledger together. A lost response can be replayed under the same request ID. Two different requests using the same revision cannot charge twice. Buyback removes the original item and credits a fraction of its original price. The item and profile properties are optional JSON fields in format 1. No table backfill is required. Older profiles can retain the legacy pickup preference, which no longer triggers collection.

A private roll freezes the level, target slot, boss pity, Sense and strength at drop time. Each mission seat reserves a successful boss guarantee through reconnects. Only claimed and settled loot changes the saved counter. Earlier staged grants without the optional source use the original odds, roll order and side rewards. Only an explicit pickup claims floor equipment. Wave and victory chests enter the usual settlement path automatically.

Defense cores live in the optional `cores` field of the realm profile: the shelf, the equipped core per defense and the shard balance. Older saves omit it until the first grant. A [reward](../packages/progression/cores.ts) carries sealed grades and shattered grades, and the settlement receipt keeps a replay from paying twice. The bonuses are rolled when the player opens the core, under the profile lock. Season rollover moves every core and shard to Eternal. A named core has a power ID from 48 up and a vault holds one of each. A second copy from a reward or a season becomes shards.

A mature companion stores its evolution in the optional `form` field, 0 or 1. Older saves omit it and keep the plain mature companion until the player chooses.

The economy uses optional format 1 fields. Older profiles can omit the shard balance until credited. Existing balance and ledger rows already support named currencies. Shards transfer to Eternal at season rollover and cannot enter escrow or a regional swap. Each realm keeps its own Sense, display item, locked cost, pin and UTC swap day, personal offers and UTC refresh day. The stock seed stays out of the [delivery projection](../packages/db/profiles.ts). Victory creates fresh offers without moving the daily limit. No DDL or data rewrite is needed.

The server reads the locked profile's current [loot rules](../packages/progression/recycle.ts) while applying fresh drop IDs. The old threshold expands to its original set of rarities on read. Each high rarity requires separate consent. Saved equipment is never scanned for automatic removal. The per-run recycling summary is bounded and coalesces additional returns by region and tier. Profile revision, UUID receipt, balances, gear and ledger commit in the same transaction. Batch requests check all IDs before mutation. The [database exercise](../tests/economy/database.ts) races identical and competing requests and tests replay after losing a response.

Before a paired client and server update, follow the [drain procedure](Operations.md) and resolve all pending, held and unwritten rewards. The content revision fence still applies to staged grants. Do not edit a revision or a pending payload to bypass it.

A status poll first probes listing and trade expiry under the season lock. If anything is due, it takes the market lock and queries again before settlement. Another poll may already have settled it. With no expiry the poll can read social data while a market writer runs. Treat that view as advisory. A purchase must check the listing again and an offer or confirmation must match the current trade revision.

[Escrow](../packages/progression/trade.ts) removes offered gold and materials from spendable balances. Unique instances remain with the owner in escrow until release. Changing an offer clears both confirmations. Cancellation refunds the owners, while completed trades transfer the goods. Auction settlement pays the seller after fees and credits the winning bidder with the goods. Preserve the original party restriction on eligible gear and omit private drop information from previews.

## Recover a reward

The [settlement queue](../apps/server/settlements.ts) orders grants by player and realm. Multiple grants can be staged together. An unwritten grant still depends on the running process. A staged grant has its original payload in `pending_rewards`. Startup reads those rows in sequence. A duplicate insert cannot replace the original roll.

`GameStore.settle` removes the pending row inside the transaction that applies the reward. It checks the receipt, ownership, season and run. It compares content revisions when both are present. The [settlement transaction](../packages/db/settlement.ts) uses the original staged payload and a `reward:<run>:<key>` receipt scoped to the owner and realm. Each drop has a separate claim by owner, realm, run and drop ID, so a later checkpoint cannot award it again. A failure during application restores the staged row on rollback.

Transient failures retry. A permanent application error pauses that player's queue for the realm and leaves staged grants available for recovery. The room holds secured totals at the last confirmed values. Follow [operations](Operations.md) before restarting or rolling back. Never manually grant the items again to fix a failed notification.

### Rank Daily victories

[Settlement](../packages/db/settlement.ts) writes `daily_scores` in the reward transaction, after the receipt check. Each owner, realm, season, UTC day, difficulty and party size keeps one row with the fastest combat time. A slower victory or a replayed checkpoint leaves it unchanged. The run's seed supplies the day, so a victory after midnight counts for the day the run began. The optional `peakParty` reward field records a larger group from earlier in combat. Older staged grants fall back to `partySize`.

[The rankings query](../packages/db/rankings.ts) serves `GET /api/daily`. Browse with `realm` and optional `day`, `difficulty` and `party`, or pass `realm` and `run` to find the board for one of your own victories. Browsing accepts today and yesterday. The route derives the viewer from the session and returns public names, times and ranks without player IDs. Blocks in either direction remove both players from each other's boards.

`player_identities.linked` keeps guests out of the public board. [Linking](../packages/db/accounts.ts) sets it, and a registered login from before the [migration](../packages/db/migrations/0003_daily_scores.sql) gains it on its next request. Until then it is treated as a guest. Maintenance removes results older than 30 days. Check these rules with [the rankings suite](../tests/rankings.postgres.test.ts).

### Count playtime

[Rooms](../apps/server/rooms.ts) credit each connected, active seat about once a second. The [playtime log](../apps/server/playtime.ts) keeps that time in memory and adds whole seconds to `playtime` in one statement per minute, and again at shutdown. A row covers one player, UTC day, activity, battlefield and hero class across both realms. Lifetime totals are sums, so maintenance keeps every row. Playtime sits outside the reward transaction and has no receipt. A crash can lose the last minute, and a commit whose reply was lost can count a minute twice. Never use it to grant anything.

`GET /api/playtime` takes no parameters. It returns the session player's own totals with [community sums](../packages/db/playtime.ts) and exposes no names or IDs. The sums scan the whole table, so Redis keeps them for three hours. A new UTC day, or a player whose own time exceeds the stored total, refreshes them early. Without Redis the scan answers directly. The [migration](../packages/db/migrations/0004_playtime.sql) credits each earlier run with the combat time in its last checkpoint, under class −1 because the hero was not saved. Preparation and Headquarters time was never recorded before it. Check these rules with [the database suite](../tests/playtime.postgres.test.ts).

## Castles and open battles

[Migration 0005](../packages/db/migrations/0005_frontier.sql) adds three tables. `frontier_world` fixes the procedural seed and generation version. `frontier_estates` stores a versioned private estate per player, indexed integer coordinates, optional ruins deadline and an optional battle checkpoint. `frontier_unlocks` grants permanent siege designs individually, including to a helper without a castle. The existing profile format and inventories stay in place.

The early Open World preview used migration 0004 before playtime. Its timestamp lets Drizzle apply playtime first, then reuse the existing estate tables, owner keys and indexes in 0005. The upgrade expects any existing tables to match the preview schema.

The [world generator](../packages/content/frontier/land.ts) reads the saved version on every restart. New worlds use version 2 climate fields. Version 1 worlds keep their districts, heights, waterways and discovery locations. Restore the original world row with its estates. Changing its version or seed would move the ground under existing buildings. Unsupported versions stop world startup before simulation. Keep an executable that understands the saved version when rolling back.

An estate may carry a private `seals` bit mask in the order of the [roadside finds](../packages/content/frontier/finds.ts). A missing value means no seals. Each first find updates the mark and any bonus or new design with the search receipt. Existing site IDs and search timestamps still apply. The collection survives destruction and relocation.

The [frontier store](../packages/db/frontier.ts) arbitrates claims and relocation under one transaction lock. Range queries include the integer anchors inside the traveler's search interval. An optional survey gives no ownership. Claim and relocation check expansion space again at purchase, including a return to the exact coordinates of expired ruins. Normal orders carry a request ID and the expected estate revision. A stale checkpoint cannot restore a paid or defeated siege. Position saves never advance the construction revision. Builder completion and production use server timestamps and catch up on access. Intact claims never expire. Seven-day ruins stop blocking claims at their deadline.

[Strongholds](../apps/server/strongholds.ts) checkpoints deployed defenses, construction damage, timers, pending attacks, participant activity, loot and the random stream at wave boundaries and every five seconds. Each private defender checkpoint can hold up to six known siege designs so a restart preserves reward choices. If an earlier checkpoint lacks this list, the host looks up that defender’s permanent designs before resuming the battle. Emergency repairs store the original damage, price basis and number of completed instalments. Builder orders reserve their paid HP and record the discount used at purchase. The server subtracts only that reserved discount as the work finishes, so a later payout keeps its new credit. Older jobs use the original restoration amount. Further damage needs a new order. A clean stop flushes pending battles.

After an abrupt interruption combat can replay from the last successful checkpoint. The server restores active battles before starting its world clock. [Recovery](../packages/sim/frontier/checkpoint.ts) rebinds pending enemy attacks to the restored targets and resumes hostile shells in flight. It recalls companions and discards unfinished friendly attacks. A defense retains its purchased core and progress. Private boss drops, including unique defense cores, stay at risk until the owner cashes out.

A retry after a lost defeat acknowledgement reuses the same receipt. If a repair or payout loses its reply, the host checks for a newer saved revision of the same siege. It confirms a cash-out only when the recorded wave and the outcome match. If a helper's saved designs cannot be refreshed at that moment, their next visit loads them.

A terminal transaction locks affected profiles in stable order, uses the [ordinary grant writer](../packages/db/settlement.ts) and writes receipts, ledgers, unlocks and the estate result together. Defeat grants nothing. The original plan and the surviving knowledge remain on the estate.

During combat the simulation and paid defenses keep running when the owner disconnects. Each break has a [two-minute grace budget](../packages/content/frontier/siege.ts) in addition to its 90 seconds of preparation. Disconnects during that break share one budget. Both timers survive checkpoints. [The next attack](../packages/sim/frontier/siege.ts) begins after preparation even if the owner remains absent. Only the owner can request a payout after a completed wave.

Use [disposable database tests](../tests/frontier.postgres.test.ts) to check claim races, wallet rollback, interrupted battles, duplicate cash-outs and expiry. Back up these tables with the rest of the game database.

## Deliver the change

The [outbox worker](../apps/server/outbox.ts) checks `game_outbox` every half second. It joins each event to its receipt, groups by owner and realm, and uses the highest revision in the group. When an online seat is behind, the worker reloads that owner's current profile and hands it to the private delivery queue. A published event records this handoff or that a refresh was unnecessary. It cannot prove the browser received the update. A replay is safe because the room ignores old revisions. Camp clients reconcile through status polls and offline players reload on sign-in.

## Evolve the data

[Save formats](../packages/db/upgrades.ts) version the realm state and all of its normalized instances together. Missing `format` means 1. This build writes 1 and ships an empty upgrade list. Both realms contribute shared discoveries, so a profile read checks both save envelopes, including versions, ordered instance lists and report IDs. An unsupported version or invalid envelope in either realm blocks the read. Only the selected realm is upgraded. Check nested gameplay data and normalized balances separately. This guard only exists in versions that include the reader. A downgrade past its introduction needs an explicit compatibility review.

Append pure steps in order. Entry zero converts 1 to 2. Supply defaults for missing fields, preserve valid zeros and old catalog indexes, and leave all identities, balances and revisions intact. Each step receives the previous result. The reader applies the chain to a copy under the player lock. The writer validates the result and rewrites every hero, gear item, rune and companion, even when a step only changed realm JSON. It batches instance writes inside one transaction. The new format, revision, receipt and outbox notice commit together. A failed operation leaves the old save readable. A second reader sees the advanced format and skips the chain. Verify with [the rollback and concurrent read fixtures](../tests/progress.recovery.test.ts).

The profile revision orders refreshes. The optional gameplay content revision identifies historical runs. Keep these separate from the save format.

- **SQL changes.** Add a migration and journal entry under [migrations](../packages/db/migrations) alongside the schema change. Leave applied migrations intact. `GameStore.migrate` holds a connection-level advisory lock across the migrator's transaction. Better Auth applies its own migrations at startup.
- **Growth.** Maintenance removes messages and Daily results older than 30 days and outbox entries published more than seven days ago. It retains receipts, ledgers, checkpoints, claims, runs and transfer history. Measure these separately before changing retention.
- **Season changes.** [Rollover](../packages/db/season.ts) takes the exclusive season lock and then the market lock. It refuses pending seasonal rewards, closes seasonal escrow, transfers progress to Eternal and records the transfer in one transaction. A zeroed seasonal membership keeps its history and `awaitingEntry` marker until the player re-enters. Inspection and a trade invitation must never start a new season for another player.

## Measure data growth

One disposable PostgreSQL account per run, first on `f4bb8fd` and again with the delivery projection, used 24 heroes and [synthetic victory rewards](../tests/progress.fixture.ts) in Eternal. Each reward had a unique run ID, ten unique drops and 3,600 seconds of combat with 360 pairs of five-digit damage values. The test ran under Node 24 on Linux with four virtual CPU cores. These are UTF-8 bytes from `JSON.stringify`, before compression, and row counts in the isolated database. They describe the fixture, independent of production load.

| Completed runs | Full profile bytes | Delivered bytes | Inventory and rune rows | Ledger rows | Receipts | Drop claims |
| -------------: | -----------------: | --------------: | ----------------------: | ----------: | -------: | ----------: |
|              0 |             40,783 |          40,783 |                      50 |           6 |       25 |           0 |
|              1 |             51,497 |          51,497 |                      62 |          12 |       26 |          10 |
|             30 |            361,455 |         215,324 |                     389 |         166 |       55 |         300 |
|             31 |            366,778 |         220,647 |                     401 |         172 |       56 |         310 |

Count PostgreSQL client queries around one `GameStore.profile` call on the existing realm. Each read issued nine statements including transaction start and commit, the season fence, player lock, membership, heroes, inventory, companions and balances. Each simulated completion added one run, checkpoint, receipt and outbox row. The profile stopped adding recent records after 30. The ledger, receipts and claims continued growing.

The 30 reports occupied 161,701 bytes. Timelines alone occupied 151,261 bytes. The [delivery projection](../packages/db/profiles.ts) sends the latest report in full and keeps totals for older runs with empty timelines and no deployment breakdown. At 30 runs this saved 146,131 bytes (40.4%) per full profile delivery. PostgreSQL still stores all 30 reports in the membership JSON. Never write the projected profile back to storage.

### Read an archived report

The [archive](../apps/client/ui/savedReport.tsx) requests `GET /api/report?realm=eternal&run=<uuid>`. The [route](../apps/server/routes/game.ts) derives the player from the session and validates the realm and run UUID. The lookup reads that owner's membership JSON for one realm, checks its format and returns the matching retained report. It neither loads inventory nor creates or upgrades a save. Missing, foreign and expired reports and unentered realms all return the same “Report unavailable.” response. Verify these boundaries with [the report tests](../tests/server.report.test.ts).

Use the [local integration setup](CodeQuality.md) and run `npm run build` followed by `npm run test:integration`. Cover [concurrent transactions](../tests/progress.postgres.test.ts), [migration and replay](../tests/progress.recovery.test.ts), [outbox retries](../tests/server.outbox.test.ts) and [ownership and balance audits](../tests/progress.audit.ts). Use only disposable local accounts and databases.
