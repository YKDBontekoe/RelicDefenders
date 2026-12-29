# Architecture

Relic Defenders runs a Preact and WebGPU client against a single Node.js game server. The server owns combat, party membership and changes to player accounts. PostgreSQL holds durable progress. Each live mission exists in the server process, so restarting the process ends those missions. Redis tracks online presence.

Start with the [local setup](../README.md#local-game). The [player handbook](Players.md) describes the controls and rules. Use the contracts and implementations below to trace what a running build does. All paths are relative to the repository root.

```mermaid
flowchart LR
  UI["Browser"] -->|HTTP| API["Fastify"]
  API -->|seat reservation| Room["Colyseus Siege room"]
  UI <-->|WebSocket| Room
  Room <-->|commands and snapshots| Mission["Mission"]
  Mission -->|rewards| Queue["SettlementQueue"]
  Queue --> Store["GameStore"]
  API --> Store
  Store <--> DB[("PostgreSQL")]
  DB -->|committed revisions| Outbox
  Outbox -->|private refresh| Room
  API <--> Presence[("Redis")]
```

## From sign-in to a live party

1. [The server entry point](../apps/server/index.ts) validates the catalogs, migrates the game tables, loads Rapier, connects Redis and starts recovery of staged rewards. [Better Auth](../apps/server/auth.ts) manages sessions and its own tables. Fastify serves Vite during development or `apps/client/dist` in production. Colyseus uses the same HTTP server.
2. The browser calls `POST /api/session`. The server resolves the authenticated identity to a player ID and reads the requested realm's profile. `POST /api/status` refreshes social data, party listings and changed profile data. The client keeps these in [Preact signals](../apps/client/store.ts).
3. [The client connection code](../apps/client/net.ts) posts an [Admission](../packages/contracts/index.ts) to `/api/admit`. A host supplies a `RunChoice`. The server creates the run ID and seed, including the shared day seed for daily missions. A guest supplies a room ID and any invitation. The server checks eligibility and issues a short-lived seat reservation.
4. The client consumes the reservation over WebSocket. [Siege](../apps/server/rooms.ts) checks the origin, session, ticket expiry, realm and identity again. On a new join it loads the player's profile and social data, verifies entry and passes [toLoadout(profile)](../packages/progression/build.ts) to `Mission.join`. The simulation receives combat-ready hero builds. Account and inventory records stay with the services that manage them.

A dropped connection reserves its seat for `RECONNECT_GRACE_SECONDS` (75 by default). Rejoining through admission calls `Mission.reconnect`. Leaving voluntarily or letting the reservation expire calls `Mission.leave` and drains rewards. During maintenance, the server invalidates pending mission travel, holds the first wave and keeps subsequent waves and combat reconnects live. A party receives a relative countdown only when eligible for teardown. The server checks outstanding writes and settlement blocks before disconnecting. A unanimous travel vote keeps the sockets, reloads the roster and replaces the mission. Room disposal stops the timer, finalizes remaining seats, waits for outstanding settlements and frees physics resources. See [Operations](Operations.md) for admission draining, readiness and shutdown.

## Campaign and party access

[Campaign access](../packages/progression/campaign.ts) reads the profile's fastest completed times. A victory settlement writes a key of the form `map-0-difficulty`. This survives recent-history eviction and guest conversion, follows the realm lifecycle and preserves earlier out-of-order clears. A new profile can play the first Campaign chapter, enter any Indoor siege or visit Headquarters. Each clear opens its region in other modes and the next Campaign chapter. A Daily result belongs to mode 5 even when it uses Campaign rules.

[Indoor siege](../packages/content/indoor.ts) appends mode 8. The regional index 0–3 still determines the boss and loot pool. Use `battlefield(map, mode)` for names, rosters and switches, and pass the mode as the fourth argument to `layout` for physics, prediction, placement, Scout and results. The validator rejects other regions for this activity. Wins use `map-8-difficulty` keys. Existing Campaign prerequisites, record shapes, Daily rotation and outdoor region IDs stay intact.

[Room admission](../apps/server/rooms.ts) checks the server's normalized choice, including the Daily seed. A reservation, invitation or menu selection cannot establish access. The room checks joining players against the active region, intersects access for the party, and rechecks profiles before a unanimously approved trip. Reconnects retain the reserved seat. The party message contains the shared available and cleared map indices. The public listing carries no player history. Successful settlement refreshes that intersection, including recovery of held writes.

[Route selection](../packages/sim/waves.ts) restricts Expedition and Raid to three distinct shared clears. A late join can narrow the remaining pool. Persisted stage history prevents a repeat and affected route votes are reset when choices change. The final destination can be common to both Expedition options with different risks. [Campaign tests](../tests/campaign.test.ts), [room tests](../tests/server.rooms.test.ts) and [the network scenario](../tests/network.ts) cover these boundaries.

## Account ownership

[The account routes](../apps/server/auth-routes.ts) accept a username and password, keep the login separate from the public name and expose only the account endpoints used by the game. [Better Auth's username plugin](https://better-auth.com/docs/plugins/username) uses the credential account table. The server supplies a random, non-deliverable identifier in its required internal email field. Login, passkey prompts and authenticator labels use the selected username. The API omits internal identifiers, session tokens and private credential details from its sign-in responses. Session cookies remain HTTP-only.

[Guest linking](../packages/db/index.ts) moves access to the same player record in a transaction. The old guest session is invalidated. A conflicting identity cannot overwrite that record. The form declares the player's intention to link. The server refuses to create a blank account if the guest cookie disappeared between opening the form and submitting it. [The migration test](../tests/auth.test.ts) starts with the original guest schema and saves inventory before installing the updated authentication tables.

[The passkey plugin](https://better-auth.com/docs/plugins/passkey) uses the canonical host as the relying party ID and the configured origin for verification. The [browser client](../apps/client/passkeys.ts) invokes the device prompt via [SimpleWebAuthn](https://simplewebauthn.dev/docs/packages/browser). The server requires discoverable credentials with user verification, a linked account for enrollment and a [recent session](https://better-auth.com/docs/concepts/session-management) for changing keys. Password sign-in still supports authenticator apps and single-use recovery codes. Passkey sign-in uses device verification.

## One frame of combat

[Controls](../apps/client/play/controls.ts) send continuous input through `net.input` and discrete commands through `net.send`. Both go to the current seat. The room validates them with [the simulation schemas](../packages/sim/types.ts).

| Message  | Contract                              | Authority                                                                                 |
| -------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| `i`      | `Input` with increasing `seq`         | The mission rejects stale frames and consumes at most one queued movement frame per step. |
| `a`      | `Intent` plus a generated `requestId` | `Mission.action` checks the current state and caches recent results per member.           |
| `s`, `d` | Public `Snapshot` or delta            | The room shares the same world view with the party.                                       |
| `p`, `q` | `PrivateState` or delta               | Each recipient has a separate baseline for drops, prompts and other private state.        |

[Touch input](../apps/client/play/touchControls.ts) and physical controls feed the same play actions. The [viewport adapter](../apps/client/play/touchViewport.ts) supplies safe areas and keyboard bounds. Pointer cancellation, focus loss and orientation changes release held inputs. A tactical marker, selection and the 3D preview share the camera projection in CSS pixels. [Placement](../apps/client/play/defensePlacement.ts) reads equipped values or the moving tower from the snapshot. The server independently checks the anchor, surface, clearance and costs before spending anything.

[The fixed-step timer](../apps/server/timestep.ts) drives [Mission.step](../packages/sim/index.ts) at 30 Hz. A step checks readiness, spawns enemies, runs delayed actions and consumes player input. During battle it advances hazards, defenses, projectiles, enemies and recovery before removing expired entities and resolving the wave. Keep transient targets, queues and timers in [Arena](../packages/sim/arena.ts). Expose only values needed by recipients through the snapshot types.

The room normally sends updates every other tick. [Prediction](../apps/client/play/prediction.ts) starts from the acknowledged local player, replays inputs newer than `Player.ack` and interpolates remote motion. A slow display frame can send up to three new commands. Keep the remaining fraction for the next preview and smooth corrections using the current frame’s elapsed time. [The client entry point](../apps/client/main.tsx) passes a display view through the [renderer API](../apps/client/render/api.ts). Keep the renderer independent of UI and networking. A predicted shot can animate immediately. For confirmed damage, the HUD, renderer and audio code share [impactOf](../packages/content/impact.ts). See [Replication](Replication.md) for MessagePack, resynchronization and hit confirmation, and [Performance](Performance.md) for timing measurements.

## From checkpoint to saved gear

Solo runs use the original mission random stream. When a teammate joins, [each seat](../packages/sim/party.ts) uses its own loot stream based on the mission seed, run ID and player ID. It survives reconnects and party departures. Each eligible kill rolls separately for each defender, with the same per-kill odds at every party size. Bosses guarantee one roll apiece. Manual and automatic collection both check the defender's private drop list. The party list on a roll determines eligibility for later trades.

[Reward rules](../packages/sim/rewards.ts) produce grants that the room collects through `Mission.drainRewards()`. [SettlementQueue](../apps/server/settlements.ts) orders work by player and realm. [GameStore](../packages/db/index.ts) stages the original reward in PostgreSQL before applying it. Startup recovery can replay a staged grant even after the room is gone.

`GameStore.settle` checks the run and season, deduplicates checkpoints by owner, realm, run and key, and claims each drop once per owner, realm and run. It calls [applyReward](../packages/progression/profile.ts) and commits the profile, checkpoint, receipt and outbox entry in one transaction. The room holds secured totals at their last confirmed values while settlement is pending.

Account changes follow a separate path. In `apps/client/store.ts`, `act` and `interact` send progression `Action` and `SocialAction` requests to `/api/act` and `/api/social`. [Database validation](../packages/db/validation.ts) parses each operation. Preserve the request ID across retries so the store can recognize an existing receipt. [The outbox worker](../apps/server/outbox.ts) refreshes affected online seats after a commit, including players who did not initiate a trade. Offline players read current state on their next session.

## Extending the game

The [content catalog](../packages/content/index.ts) assigns zero-based IDs by array position. Preserve existing positions when adding entries. Check schema bounds, packed fields, progression tables and save data before expanding a range. [Progression catalogs](../packages/progression/catalog.ts) and [skill definitions](../packages/progression/skills.ts) supply item and build rules. Startup runs `validateContent` and `validateProgression`.

### Change an enemy attack

For a wider Slam, adjust both the radius passed to `tell` and the matching `hostileArea` in [ai.ts](../packages/sim/ai.ts). The delay is measured in ticks. Keep the warning attached to the caster so [cancelCast](../packages/sim/damage.ts) can retire it on interruption. Check the warning, a target on either side of the new boundary and a kill during windup. Start with `tests/sim.encounters.test.ts` and `tests/sim.combat.test.ts`. Compare class outcomes using the [balance scenarios](Balance.md).

### Move a bridge

Locate the crossing in [the first five regions](../packages/content/missions.ts), [the strongholds](../packages/content/strongholds.ts) or [a side route](../packages/content/districts.ts). Follow [layout(map, seed, state)](../packages/content/layout.ts) through switch variants and [outer approaches](../packages/content/outskirts.ts). Coordinates use metres, positive Y up and yaw in radians from positive Z toward positive X. [Movement](../packages/sim/move.ts) and [placement](../packages/sim/build.ts) are the only simulation modules the browser imports at runtime. Server [navigation](../packages/sim/navigation.ts) and [Rapier queries](../packages/sim/physics.ts) also depend on these solids. Check `tests/lanes.test.ts` and `tests/paths.test.ts`, then inspect the crossing in WebGPU. [Rendering](Rendering.md) describes the editable models, `scripts/assets.ts`, generated files and gallery checks.

### Add a forge operation

Extend `CraftOperation` in [progression types](../packages/progression/types.ts) and the parser in `packages/db/validation.ts`. Implement the quote and mutation in [previewCraft and craft](../packages/progression/loot.ts). Wire the UI through `store.act`. The room checks `Mission.talkingTo` for a connected player near [Brann](../packages/content/npcs.ts) at facility 1. `validateStation` requires this conversation for craft operations except salvage. Cover costs in `tests/progress.test.ts`, duplicate submissions in `tests/progress.postgres.test.ts` and loss of access after walking away in `tests/sim.fortress.test.ts` and `tests/server.services.ts`.

## Compatibility and release checks

| Boundary             | What changes together                                                                                                                                                                                                                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Wire protocol        | Update `protocol` in `packages/contracts/index.ts` for incompatible wire changes. Exercise both directions of [patch.ts](../packages/contracts/patch.ts) in `tests/patch.test.ts`.                                                                                                                                       |
| Shared game revision | [revision.ts](../scripts/revision.ts) hashes TypeScript paths and bytes in content, simulation, contracts and progression. Vite embeds the value and the server computes it at startup. Admission returns HTTP 409 on a protocol or revision mismatch. Rebuild, restart and reload together.                             |
| Player records       | `Profile.revision` orders profile refreshes. [storage.ts](../packages/db/storage.ts) reconstructs profiles from realm state, ordered entities and balances. Supply defaults or backfill existing records when adding fields. Preserve optional historical `contentRevision` values on runs, pending rewards and history. |
| Database schema      | Pair [schema.ts](../packages/db/schema.ts) changes with a new Drizzle migration and metadata in `packages/db/migrations`. Verify old records and queued grants with the PostgreSQL and recovery fixtures.                                                                                                                |
| Browser distribution | [The release manifest](../infra/manifest.ts) hashes built files independently. A client-only model or sound change can alter the distribution while the shared revision stays the same.                                                                                                                                  |

Use [Code quality](CodeQuality.md) for the import rules and exact verification commands. Run `npm run check` for normal development. Database, authentication and browser fixtures need their configured environments. Use the documented integration run for changes that cross those boundaries.
