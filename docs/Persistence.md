# Persistence

Use [GameStore](../packages/db/index.ts) for durable game operations. PostgreSQL holds saves, account links, economic history and pending rewards. Redis holds short-lived online presence. A live room can disappear while a reward is pending, so recovery must work without the room, socket or original HTTP request.

## Choose a transaction

[GameStore](../packages/db/index.ts) owns the database handle and migration lock. Use its methods to keep the transaction boundary in one place. [Accounts](../packages/db/accounts.ts) resolve identities. [Profiles](../packages/db/profiles.ts) handle inspection and actions. [Social transactions](../packages/db/social.ts) cover polling and escrow. [Settlement](../packages/db/settlement.ts) stages and applies rewards. [Events](../packages/db/events.ts) handle publishing and maintenance.

Add a member to the [action union](../packages/progression/types.ts), then register its strict schema and station in [validation](../packages/db/validation.ts). The server checks the current resident against this registry. Only salvage is portable among forge operations. For profile changes, register a [handler](../packages/progression/profile.ts) with an ownership selector. Use `on(hero, ...)` to resolve a hero from the authenticated player's roster. Use `on(self, ...)` for the whole profile and check every secondary input in the rule. For [social actions](../packages/db/market.ts), declare the ownership policy in the schema registry. Authorize the peer, trade or listing and lock every affected profile before dispatch. The compiler requires entries in both the registry and the handler table.

## Trace a save

The [schema](../packages/db/schema.ts) splits each profile across several tables. Follow [readProfile and writeProfiles](../packages/db/storage.ts) together when changing a field.

- **Identity.** Better Auth manages login credentials and sessions. `player_identities` maps an authentication ID to a stable `players.id`. A partial unique index allows one active identity per player. The player row holds the public name, friend code and shared cosmetics.
- **Realm.** `realm_memberships` holds one revision and JSON state per owner and realm. The state contains the season, progression, home, recent records and ordered lists of instance IDs. Reads also combine discoveries across realms. Inventory, currencies and deck membership stay scoped to the selected realm.
- **Instances.** `heroes` carries deck slots. `item_instances` holds gear and runes. An equipped item points to its hero and a socketed rune points to its gear. `companions` records the active hero, if any. Writes validate ownership, slot compatibility and unique attachment before replacing changed rows. A transfer removes conflicting locations on both sides before inserting either side, preserving instance IDs.
- **Balances.** `balances` stores the four wallet currencies and indexed counts for eggs, materials and extracted effects. Reads cross-check those counts against the save. Writes require nonnegative safe integers and add each changed amount and resulting balance to `ledger_entries`. Keep the old profile intact until the writer calculates the differences.

### Link a guest

[Account routes](../apps/server/auth-routes.ts) accept a username independently of the public player name. [The authentication handler](../apps/server/auth.ts) compares the form's guest-link intent with the current session. A missing guest cookie during an intended upgrade must stop registration. Signing in to an existing account from a guest through username or passkey also requires resolving the guest save first.

The provider's linking callback calls `GameStore.link`. The game transaction takes the identity advisory lock, checks both mappings, marks the guest mapping converted and points the new login at the original player. The same completed link can be replayed. A conflicting mapping cannot replace a guest's progress. The callback deletes the old guest sessions after the mapping transaction. Even before deletion, `identify` rejects a converted mapping. Test the transition with [existing guest inventory](../tests/auth.test.ts) and a second browser profile.

## Write in a consistent order

1. Resolve the player from the session. Check the [active resident conversation](../apps/server/rooms.ts) for forge and market operations. Parse the action with the [database validators](../packages/db/validation.ts). An item UUID or friend code by itself grants no authority.
2. Take the shared season advisory lock. Social mutations and maintenance then take the exclusive market advisory lock. Lock the affected player rows in ascending UUID order with `lockPlayers`. For a multi-party change include the counterparty and any displaced bidder.
3. Check the receipt for the operation under the same owner and realm. Preserve the request UUID on network retries. Actions use `action:<request>` and social changes use `social:<actor>:<request>`. Replaying an accepted operation returns current state without applying the mutation twice.
4. Apply the [progression rules](../packages/progression/profile.ts) or [exchange](../packages/db/market.ts) inside the transaction. Write all affected profiles, balances, ledger rows, receipts and outbox entries together. Pure social changes can journal an operation without advancing the profile revision. A failed transaction rolls back its changes.

A status poll first probes listing and trade expiry under the season lock. If anything is due, it takes the market lock and queries again before settlement. Another poll may already have settled it. With no expiry the poll can read social data while a market writer runs. Treat that view as advisory. A purchase must check the listing again and an offer or confirmation must match the current trade revision.

[Escrow](../packages/progression/trade.ts) removes offered gold and materials from spendable balances. Unique instances remain with the owner in escrow until release. Changing an offer clears both confirmations. Cancellation refunds the owners, while completed trades transfer the goods. Auction settlement pays the seller after fees and credits the winning bidder with the goods. Preserve the original party restriction on eligible gear and omit private drop information from previews.

## Recover a reward

The [settlement queue](../apps/server/settlements.ts) orders grants by player and realm. Multiple grants can be staged together. An unwritten grant still depends on the running process. A staged grant has its original payload in `pending_rewards`. Startup reads those rows in sequence. A duplicate insert cannot replace the original roll.

`GameStore.settle` removes the pending row inside the transaction that applies the reward. It checks the receipt, ownership, season and run. It compares content revisions when both are present. A checkpoint is unique by owner, realm, run and key. Each drop has a separate claim by owner, realm, run and drop ID, so a later checkpoint cannot award it again. A failure during application restores the staged row on rollback.

Transient failures retry. A permanent application error pauses that player's queue for the realm and leaves staged grants available for recovery. The room holds secured totals at the last confirmed values. Follow [operations](Operations.md) before restarting or rolling back. Never manually grant the items again to fix a failed notification.

## Deliver the change

The [outbox worker](../apps/server/outbox.ts) checks `game_outbox` every half second. It joins each event to its receipt, groups by owner and realm, and uses the highest revision in the group. When an online seat is behind, the worker reloads that owner's current profile and hands it to the private delivery queue. A published event records this handoff or that a refresh was unnecessary. It cannot prove the browser received the update. A replay is safe because the room ignores old revisions. Camp clients reconcile through status polls and offline players reload on sign-in.

## Evolve the data

- **Save compatibility.** The current JSON has no explicit format version. Drizzle's JSON types provide compile-time information. Reads rely on the stored shape and selected integrity checks. Profile revision orders refreshes. The optional gameplay content revision identifies historical runs. Neither identifies a save format. Supply defaults for missing fields and shorter catalog arrays. Preserve all old indexes. An upgrade that changes stored instance data must rewrite every affected row before marking a new format complete. The ordinary writer skips unchanged rows.
- **SQL changes.** Add a migration and journal entry under [migrations](../packages/db/migrations) alongside the schema change. Leave applied migrations intact. `GameStore.migrate` holds a connection-level advisory lock across the migrator's transaction. Better Auth applies its own migrations at startup.
- **Growth.** The profile carries up to 30 recent records including timelines. This bounds the list while full profile reads still load it. Maintenance removes messages older than 30 days and outbox entries published more than seven days ago. It retains receipts, ledgers, checkpoints, claims, runs and transfer history. Measure these separately before changing retention.
- **Season changes.** [Rollover](../packages/db/season.ts) takes the exclusive season lock and then the market lock. It refuses pending seasonal rewards, closes seasonal escrow, transfers progress to Eternal and records the transfer in one transaction. A zeroed seasonal membership keeps its history and `awaitingEntry` marker until the player re-enters. Inspection and a trade invitation must never start a new season for another player.

Use the [local integration setup](CodeQuality.md) and run `npm run build` followed by `npm run test:integration`. Cover [concurrent transactions](../tests/progress.postgres.test.ts), [migration and replay](../tests/progress.recovery.test.ts), [outbox retries](../tests/server.outbox.test.ts) and [ownership and balance audits](../tests/progress.audit.ts). Use only disposable local accounts and databases.
