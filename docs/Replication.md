# Replication checks

The server runs the simulation at 30 ticks per second. It publishes every second tick over an ordered Colyseus room connection. A client gets a public snapshot and its own private state. Private rolls, protection choices, conversations and account rewards stay out of public frames.

## Confirmed weapon hits between snapshots

On a tick without a scheduled world update the [room](../apps/server/rooms.ts) can send the shooter a `hits` message with the run ID, map, tick and up to 32 confirmed weapon sparks. Only the next tick after the current public baseline is eligible. The [HUD](../apps/client/play/feedback.ts) remembers the effect IDs until the next snapshot so the same damage never appears twice. A missing message or excess contacts fall back to normal replication. The cue leaves public and private baselines untouched. See the [closing shot test](../tests/server.rooms.test.ts) and [feedback checks](../tests/client.feedback.test.ts).

Room snapshots can include the optional `Player.confirmed` for [local movement replay](Client.md). It holds the movement state before the first guessed step. The public position still shows the guess, so other viewers see continuous motion. A fresh input removes the field. Rebuild both peers for the shared content revision.

## Packet behavior

| Key | Payload                         | Consumer behavior                                                                      |
| --- | ------------------------------- | -------------------------------------------------------------------------------------- |
| `s` | Full public snapshot            | Replace the public baseline.                                                           |
| `d` | Public delta with a source tick | Apply only when the stored tick matches. Request a fresh baseline on mismatch.         |
| `p` | Full private state              | Replace this player's private baseline.                                                |
| `q` | Private delta                   | Apply to that player's last private state. An unchanged private state needs no packet. |

The server sends both baselines to new and reconnected clients, on resynchronization, every 300 ticks, at a map change and at the final result. Public updates can share the same encoded packet across recipients. Every private comparison uses the last delivered state for that recipient. A private delta has no tick of its own and depends on ordered delivery.

[Room snapshots](../packages/sim/index.ts) include optional `upgrades` keyed by permanent defense ID until tier five. The [simulation](../packages/sim/defenses.ts) quotes the current permanent values and each available next tier using copies of the placed defense and its stats. Only power, delay in ticks, range and maximum health leave the server for this preview. A tier change replaces the cached quote. The server still validates tier, branch, position and funds on the upgrade request.

The private party control message includes `reconnecting` only while seats are held. Each entry has a member ID and milliseconds remaining at send time. The [browser](../apps/client/ui/reconnecting.tsx) subtracts elapsed time since receipt. The room controls expiry, and public party listings omit reservations.

The server derives a weapon's cosmetic finish from the equipped [gear tier](../packages/progression/catalog.ts). The public hero's optional `finishes` array follows the same two slots as `weapons`, `elements` and `skins`. Zero means standard, and 1 through 4 mean Legendary through Divine in order. When both slots are standard the server omits the field. Receivers also treat a missing value as standard, including when a delta deletes the field. The [round-trip test](../tests/patch.test.ts) covers swaps, reconnects and changing back to a plain pair. Inventory IDs, uncollected gear and roll details remain private.

A viewer with more than 64 KiB of unsent data gets no room updates until the socket falls to 8 KiB. The [delivery path](../apps/server/delivery.ts) then sends one full public and private frame, so a slow connection does not play through a queue of old updates. The size of a full frame still in transit is added to the limit, because a crowd's frame can exceed 64 KiB by itself. Receipts and profile changes wait in order with that frame. Other viewers are unaffected. See the [slow connection test](../tests/server.rooms.test.ts).

An edit can replace or delete a field, update a subtree, resize a list, or map new entity positions to old positions. Loot on the ground uses the nested roll ID. Other keyed lists use each entry's ID. Retained objects keep their identity for interpolation. Changed objects are copied. MessagePack carries an explicit `undefined` as `null`, while a field deletion removes the key.

The [private snapshot builder](../packages/sim/private.ts) can share unchanged receipt arrays with the last successful delivery to the same seat. It detaches mutable arena data, including a roll's eligibility list and saved level, target and pity. A lifted or relocated drop retains its roll while sending new coordinates. Full frames start with a fresh copy. The [delivery path](../apps/server/delivery.ts) still holds secured totals and banked items at the last confirmed state while a save is pending.

## Protocol 11 enemy steps

Rebuild both peers together. The room places enemy positions and headings on a 5 mm (and 0.005 radian) grid before it sends a frame. The simulation keeps full precision. A changed enemy row starts with the number of unchanged rows since the last one, followed by its field mask. Position fields then travel as whole grid steps, usually one byte each. If either frame is off the grid, the gap is sent as its bitwise complement and the row carries full values. The [codec](../packages/contracts/patch.ts) therefore stays exact for any pair of frames. See the [replay test](../tests/patch.test.ts).

## Protocol 10 Expedition journey

Rebuild both peers together. The public `routeOptions` and `routeVotes` and the private `route` are gone. An Expedition sends an optional public [`journey`](../packages/sim/views.ts) with stops, path, log, votes and closing tick. Offers, prices and results stay in the private `stop`, and `burdens` lists the player's own drawbacks. Other modes send none of these fields. The [two-client check](../tests/network.journey.ts) votes, answers and reconnects against a running server.

## Protocol 9 private equipment and carrier

Rebuild both peers together. The public snapshot adds an optional `carrier` pointing to an existing enemy ID. Clearing it ends the marker. It carries no roll or party information. The server validates a nearby pickup against the requesting seat's own list and rechecks every line of sight.

For two or more private receipts, the [keyframe codec](../packages/contracts/private.ts) replaces repeated party lists and frozen roll settings with indices into a per-recipient dictionary. The client expands these before storing a baseline or applying deltas. Reconnects do not depend on a previous dictionary. A bad reference triggers resynchronization. Unchanged private state still sends no packet.

On Linux x64 and Node 24.22.3 the [eight-seat Raid fixture](../tests/economy.load.test.ts) measured 150,179 bytes expanded and 45,549 bytes encoded for a 300-item floor. With 420 items the same comparison was 209,977 and 63,347 bytes. One additional drop took 528 bytes in either case. These are MessagePack payloads for a single recipient before transport headers, using shared eligibility and Sense settings. Varying the party or settings adds dictionary entries.

## Protocol 8 parties and readiness

The server filters `/api/status` by realm, blocks and the leader's visibility policy. A party summary includes the name, leader, original choice, current map, phase, wave, size, capacity and join availability. Invitations stay in member-only control updates. A `privacy` message from the leader changes the name or visibility in place.

For a switch, `/api/admit` binds the requested party to the current source room and socket seat. A disconnected reservation has no socket seat. The source remains active while the destination loads the profile and checks entry. [The room](../apps/server/rooms.ts) repeats these checks at socket admission and moves the active registration synchronously. A failed or stale admission leaves the original seat intact. A successful transfer closes the former transport with code 4101. The browser replaces the chat, voice and frame baselines before consuming new packets.

The public frame carries each player's ready flag and the server's remaining ticks. A negative value means there is no countdown. Use the same `ready` command with the current wave and `phase` of `prep` or `postmatch`. A missing phase is valid only for preparation. `postmatch` keeps replication active for movement and personal pickups. Only `victory` and `defeat` open the final report. A tower keeps the original owner ID and carries the owner's last display name if the builder leaves. `allySpent` identifies the amount excluded from the seller's refund.

Protocol 8 also packs changed [enemy rows](../packages/contracts/patch.ts) as the destination index, a field mask and the exact changed values in ascending bit order. IDs determine reuse after removals and reordering. New enemies still arrive as full objects. The mask table must cover every public enemy field except its ID. A malformed mask, missing value or type mismatch rejects the update and the browser requests a new baseline. Full frames continue to carry the complete public snapshot.

## Protocol 7 and display labels

Admission checks both the [protocol](../packages/contracts/index.ts) and shared content revision. A stale client gets HTTP 409 with code `REFRESH` and a request to refresh the page. Rebuild and restart both peers together.

| Field                                       | Visibility | How to use it                                                                                                                                     |
| ------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Effect.cueKind`                            | Public     | Distinguish variants of the same visual effect. For example, `slam` and `crystalBeam` need different warning shapes. Generic effects can omit it. |
| `Player.buffKinds`                          | Public     | Match the order of `buffs`. Use the IDs for trigger timing and the strings for display.                                                           |
| `Snapshot.noticeBoss`                       | Public     | Suppress a duplicate entrance hint while its boss is present. Zero is a valid boss ID.                                                            |
| `PrivateState.promptKind`, `promptResident` | Owner only | Offer a contextual action. A talk offer names the resident by index. Only `talkingTo` represents an open conversation.                            |
| `PrivateState.weaponReload`                 | Owner only | Read the active hero's weapon-specific percentage by slot and add it to the hero's reload stat.                                                   |

Define labels in [content](../packages/content/cues.ts) and use [cue types](../packages/sim/cues.ts) for dispatch. A windup stores its private `purposeKind` until impact. Translated text must never select an impact, a counter, a sound or an input action. Check [delta round trips](../tests/patch.test.ts) and both [simulation](../tests/sim.cues.test.ts) and [client](../tests/client.cues.test.ts) behavior after renaming a label.

## Defense placement and firing

Since protocol 6, `Snapshot.du` gives every player the same remaining Defense Units. The [arena](../packages/sim/arena.ts) subtracts the cost of each surviving permanent defense from the current region's budget, even if its builder has left. The server checks this balance and the builder's `Player.mana` on each placement.

`PrivateState.placement` mirrors the active hero's equipped slots and travels with the private costs. Each entry contains a kind, effective range in metres, full firing angle in radians and element. A hero switch refreshes both lists. A slot from a previous hero is ignored if the kind changed. A placed defense publishes its own range, angle, specialization and evolution for everyone to see. Moving preserves these values. The client never supplies them to the server.

`Tower.activated` records the start tick of a confirmed attack, reflection or service. `Effect.tower` identifies direct effects that start on an animated mount. Piercing hits and secondary explosions keep their own origins. The [animation controller](../apps/client/render/defenses/defense-motion.ts) can finish a reload after the tracer has expired. Damage totals and local frame counts do not start a fresh attack. A relocation clears the old activation. All three new fields are optional for snapshot decoding. Rebuild both sides for the changed content revision.

## Confirming attacks

The local trigger can start a firing animation immediately. The simulation confirms a discharge in `Player.lastShot`, which records the input sequence, simulation tick, weapon ID, alternate mode, charge ticks and the final cooldown interval in ticks. Pellets and multishot projectiles share one discharge. Drawing a bow, raising a shield and sending a remote detonation command leave the previous shot unchanged. Reconnecting clears it.

The latest shot can prove a discharge even when it misses. It cannot prove a hit. It is also a snapshot field, so two shots between successive updates can share the same visible confirmation. Reconcile held inputs with both tick and sequence. The server remains the source of truth for ammo, hit and reward totals.

Use `impactOf(effect)` from `packages/content/impact.ts` to identify a confirmed enemy contact. A direct-hit `spark` carries the actual damage dealt, the owner, element, critical flag and enemy ID in `victim`. Ray and projectile hits place the spark on the simulation collision surface. Splash attacks use the side facing the blast. A lethal hit also creates a `death` effect at the victim's position plus 0.65 metres of height. It preserves the identity of an enemy already removed from the snapshot. Group these by owner, victim and start tick to avoid double-counting a kill. A secondary effect can produce a death without a matching spark. A tower destruction and an objective hit have no enemy contact data.

The `impact` integer in each of these effects uses 30 bits for the original catalog. Bit 30 is reserved for additional enemy kinds in protocol 7. Decoding it also supplies a representative material from the enemy family, guarding state and weak point flag. This describes the hit rules, independent of decorative mesh details.

| Bits  | Decoded value                                                                                 |
| ----- | --------------------------------------------------------------------------------------------- |
| 0–7   | Incoming yaw, one turn divided into 256 steps                                                 |
| 8–14  | Incoming pitch, from −90° to +90° in 126 steps                                                |
| 15–19 | With bit 30 clear, enemy 0–19, training dummy 20 or boss 21–30                                |
| 20–24 | Weapon 0–14, defense 15, spell 16, pet 17 or environment 18. Codes 19–31 map to weapons 15–27 |
| 25–29 | Guard mitigated damage, weak point, part broken, cast interrupted and lethal, in order        |
| 30    | When set, bits 15–19 give the enemy kind minus 21 (kinds 21–52)                               |

These are compact presentation fields. The simulation resolves damage before quantization. It reserves one real contact for each successful player weapon attack or spell when the usual 220-effect limit is reached. Secondary feedback can be dropped. Death effects and hostile warnings remain eligible. The simulation retires a warning when its caster dies, is interrupted or changes phase. It keeps independent hazards such as a Sapper's delayed explosion.

The last enemy can die on the tick that starts preparation. During a same-map transition, the shot, hit and death effects remain visible until their usual expiration. Pending attacks, warnings and hazards are cleared. A region change clears all effects so the new arena does not inherit impacts at coordinates from the previous map. A replication regression in revision `0b6156bbcd56f7d16d7b` checks the final kill, the first preparation frame, a reconnect and expiry.

## Campaign and moving platforms

The server includes the party's common `campaign.available` and `campaign.cleared` indices in party updates. Individual best times and the underlying profile stay private. A room listing does not expose the party's history. A proposal is advisory until the server rechecks entry on the saved profiles.

On Crown of Chains, the destination is encoded by the ordinary switch state. During travel only, `Snapshot.liftStep` identifies the current step on the shared [30-step curve](../packages/content/lifts.ts). Both client and server resolve the same two heights. Applying the patch at a stop must remove the field, including during a reversal. [The rider regression](../tests/lifts.test.ts) checks encoding, application and intermediate render positions.

## Reproduce

Run these commands from the repository root with dependencies installed.

```sh
node --import tsx --test tests/patch.test.ts
node --import tsx tests/patch.bench.ts 30
node --import tsx tests/sim.bench.ts 120
```

The eight replication tests compare decoded deltas with independent, fully encoded and decoded snapshots. They cover immutable baselines, out-of-order ticks, nested object reuse, deletions, roster changes, eight full four-hero decks, a 96-item receipt window, eligible trading partners after a player leaves, display name changes while disconnected, private conversations including NPC zero, and a lethal hit received after the enemy disappeared. A seeded test applies 150 consecutive entity edits. A combat replay reconstructs 120 consecutive public updates and each connected player's private stream through a reconnect.

## Payload and patch processing

Measured on 27 December 2026 on an Apple M3 Pro, macOS arm64, Node 26.7.0. The game content revision was `eb90be05b84b7a401b28`. Each scene used two seconds of warmup and 450 measured updates over 30 seconds of simulated play. Each player had four heroes created through progression, with equipment and appearance. The fixture replenished enemies, kept objectives alive, issued moves, attacks and casts, seeded drops, banked rewards and reconnected one player in multiplayer scenes.

The **Full** column measures sending complete public and private states at 15 Hz using exactly the same snapshots. **Sent** includes regular keyframes and the reconnect cost. Rates are KiB/s per viewer, averaged across the configured seats and measured time. **Peak** is the largest combined public and private update for one viewer, in KiB. Values are independently rounded.

| Players | Enemies | Initial receipts per player |   Full | Public | Private |  Sent | Saved |  Peak |
| ------: | ------: | --------------------------: | -----: | -----: | ------: | ----: | ----: | ----: |
|       1 |      25 |                           0 |  169.6 |   23.9 |     0.5 |  24.4 | 85.6% |  13.4 |
|       4 |     100 |                           0 |  534.7 |   76.3 |     0.7 |  77.0 | 85.6% |  42.9 |
|       8 |     100 |                           0 |  738.0 |   98.8 |     0.9 |  99.7 | 86.5% |  66.6 |
|       8 |     200 |                           0 | 1042.6 |  154.2 |     0.9 | 155.1 | 85.1% |  80.2 |
|       8 |     200 |                          96 | 1572.5 |  154.7 |     4.6 | 159.3 | 89.9% | 117.5 |

At eight players and 200 enemies with 96 prior receipts per player, preparing and encoding the public and all private updates took 0.772 / 0.923 / 1.369 ms at p50 / p95 / p99. One observer decoded and applied both streams in 0.194 / 0.332 / 0.622 ms. In that run, 78.0% of player updates required no private payload. These timers exclude the simulation, snapshot copying and computation of the full-frame comparison.

## Simulation stress run

A separate run on the same host used game content revision `ade1ebec5f992e55f431`, before the new attack confirmation fields. Each of twelve scenes ran for 120 simulated seconds after two seconds of warmup. This workload used level-50 four-hero decks, dense projectile chains, active towers, repeated action commands and roster reconnects. Towers were repaired and heroes protected by the fixture to keep the workload active. Time per tick includes the simulation, input processing, horde replenishment and, every other tick, snapshot copying and MessagePack encoding.

| Players | Target enemies | Towers | p50 ms | p95 ms | p99 ms | Ticks over 33.3 ms | KiB/s per viewer |
| ------: | -------------: | -----: | -----: | -----: | -----: | -----------------: | ---------------: |
|       1 |             25 |      7 |  0.210 |  0.478 |  0.920 |                  0 |               29 |
|       1 |             50 |      7 |  0.280 |  0.426 |  0.630 |                  0 |               46 |
|       1 |            100 |      7 |  0.424 |  0.648 |  0.761 |                  0 |               76 |
|       1 |            200 |      7 |  0.730 |  1.097 |  1.257 |                  0 |              127 |
|       4 |             25 |     14 |  0.357 |  0.616 |  0.747 |                  0 |               71 |
|       4 |             50 |     14 |  0.483 |  1.043 |  1.993 |                  0 |               96 |
|       4 |            100 |     14 |  0.683 |  1.280 |  1.865 |                  0 |              129 |
|       4 |            200 |     14 |  1.115 |  2.174 |  3.384 |                  0 |              176 |
|       8 |             25 |     24 |  0.646 |  1.128 |  1.499 |                  0 |              121 |
|       8 |             50 |     24 |  0.831 |  1.871 |  2.968 |                  0 |              153 |
|       8 |            100 |     24 |  1.166 |  3.089 |  4.520 |                  0 |              183 |
|       8 |            200 |     24 |  1.494 |  3.178 |  4.781 |                  1 |              218 |

One of 43,200 measured ticks crossed the 30 Hz budget. At eight viewers and 200 enemies, the average combined outbound payload was about 1.70 MiB/s for that room. Leave capacity for larger keyframes and traffic outside these streams.

Both benchmarks run in one Node process. The bandwidth figures count encoded simulation payload only. WebSocket and TLS overhead, database and authentication work, voice, social messages, browser rendering, network latency and packet scheduling require separate measurements. These results describe the tested workloads and host. They do not establish production room capacity or client frame rates.
