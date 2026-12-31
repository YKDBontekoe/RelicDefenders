# Open World and Castle Defense

## Integration decisions

The [one game process](decisions/one-game-process.md) already authenticates a stable player, assigns one Colyseus seat and owns the clock. All Open World parties share one frontier there. Each party keeps its existing privacy, invitations, voice, voting and admission. Someone walking past sees nearby actors and structures, without gaining party membership or access to anyone's inventory. The frontier uses Eternal to keep one castle per account without moving resources across the seasonal boundary. A guest upgrade keeps the player ID. The feature flag is checked on the server.

[Headquarters](../packages/content/castle.ts) is an authored interior. The [outskirts](../packages/content/outskirts.ts) extend bounded mission layouts. Neither stores terrain chunks, claims or an overworld. Both remain available with their existing controls. The new mode appends an ID. Daily rotation, Campaign gates and ordinary mission rules remain separate. The difficulty selector already admits Normal through Rift 10000 without a separate unlock table.

| Need              | Integration                                                                                                                                                                                                                                                                                                                      |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ground and travel | The world seed and generation version select a deterministic height field and points of interest. Generate terrain separately from structures. Use the same height and collision samples for the camera, hero prediction, weapons and navigation.                                                                                |
| Party and combat  | Reuse the room, input queue, 30 Hz [Arena](../packages/sim/arena.ts), [attack pipeline](../packages/sim/damage.ts), original encounters and private 15 Hz delivery. Give each siege its own targets and each viewer a spatial baseline.                                                                                          |
| Fortifications    | Use the 24 [defenses](../packages/content/defenses.ts), an owned source hero's [real build](../packages/progression/build.ts), the same tier branches, targeting, crits, elements and pulses. The frontier pays gold instead of using a mission DU allocation.                                                                   |
| Economy           | A new player has 400 gold. Leave room for defenses after a core purchase. Farms yield gold, lumber mills Essence, mines regional material and workshops Rift Crystals. Never mint Crown Shards passively. Use the existing balance writer and ledger.                                                                            |
| Loot              | Independent server rolls use [loot rules](../packages/progression/loot.ts) and [reward application](../packages/progression/profile.ts). Keep unsettled loot and cosmetic plans out of the profile. A single transaction pays all eligible participants. No ordinary five-wave banking, item protection or extraction in sieges. |
| Presentation      | Build on the Babylon Lite [WebGPU pipeline](../apps/client/render/core/pipeline.ts), batched models, existing rigs, particles, shoulder camera and control dispatcher. Use shared scenery meshes with distance detail.                                                                                                           |

## Storage plan

Migration `0005_frontier` adds a world seed and generation version, indexed estate locations, and recoverable battle state. The estate holds private knowledge, builders, designs, history and the current castle or timed ruins. Positions in designs are relative to the core. Static land is never written out. New terrain generators must keep a reader for occupied worlds. Dormant holdings need no game clock. Calculate work and production from authoritative timestamps on access.

Lock the claim space before competing placements, then lock affected players in sorted order under the season fence. Check the expected estate revision and operation receipt, validate the action, and commit the layout, profile differences, ledger and outbox together. Use the battle identity to fence a repeated settlement. A recoverable checkpoint includes participants, unclaimed rolls, spawn progress, live enemies, structural health and clocks. A server restart resumes the last saved defense. Existing profile format 1 is unchanged. The optional [land survey](../packages/content/frontier/survey.ts) searches just the active anchors and unexpired ruins around the traveler. The suggested flag is private and never locks a parcel.

## Initial measurements

On `915d6ac`, content `d982624ba8281c586c5e`, Linux x64, Xeon Platinum 8573C, four CPU quota, Node 24.22.3, `node --import tsx tests/sim.bench.ts 12` measured 360 ticks after 60 warm-up ticks per scenario. Eight players with 23 defenses and 200 foes took 8.61 ms at the 95th percentile including frame preparation and 181 KiB/s per viewer. The [CPU scene test](../tests/client.scene-bench.ts) with 180 frames and 200 raid foes measured 8.28 ms at p95, 5,848 joints, 1.41 million triangles and 984 ms building the first models. Neither benchmark includes a GPU, database or production traffic.

Dense full-field navigation allocates in proportion to the square of the boundary. Scanning every enemy per tower, rebuilding an entire scene on a wall edit and repeating a full keyframe per observer also grow poorly. Use spatial queries, bounded batches, shared model keys, dormant unloading, incremental spawn scheduling and per-viewer deltas. Profile the new workload before setting live enemy pressure. Keep deferred spawns in the wave. Do not cap the number of purchased defenses.

### Castle workloads

On the same host, `npm run bench:frontier -- 10` used 60 warm-up ticks followed by 300 measured ticks, with 2,200 components, 180 defenses and 360 enemies per siege. The single siege had four viewers, including the owner. Two concurrent sieges had four viewers total. The [fixture](../tests/frontier.load.ts) raised core HP to sustain the entire run.

| Content revision       | One siege, tick p95 | Two sieges, tick p95 |
| ---------------------- | ------------------: | -------------------: |
| `4261be38d3e80f492e39` |            91.06 ms |            157.30 ms |
| `cf98abc7176ea0a11914` |            10.48 ms |             17.02 ms |

The second run still had one tick over 33 ms in the two-siege case, with a 114.35 ms maximum. The highest viewer rates were 229 KiB/s public and 30 KiB/s private. Serializing the separate recovery checkpoint took 31.7 ms outside the tick measurement. With 180 measured frames, `npm run bench:frontier:scene` measured CPU posing and packing p95 of 43.84 ms at `3340b8753c8e0534e676` and 12.91 ms at `cf98abc7176ea0a11914`. These are development samples with synthetic placements. They exclude background saves, real network conditions, GPU submission and HUD presentation. Public device and large room capacity remain unverified.

## Implementation and verification checklist

- [x] **1. Shared field.** Gate the mode, migrate safely, stream reproducible chunks and verify two parties share the field.
- [x] **2. Ownership.** Race first claims, check proximity and reserved footprints, place modular structures in third person and revisit them.
- [x] **3. Builders and defenses.** Advance an offline queue, combine heroes, exercise upgraded weapons and test independent damage and repairs.
- [x] **4. Siege.** Start by consent, attack from every side, verify lives, the 90-second interval, milestones, autonomous defenses and total defeat.
- [x] **5. Stakes.** Lock modifiers, test private rewards, settlement replay and rollback, preserve designs and reclaim seven-day ruins.
- [x] **6. Helpers.** Distinguish visitors and defenders, test late participation, independent battles, disconnects and recovery.
- [x] **7. Estates.** Verify production, interiors, working facilities, demolition, full-price rebuilds and atomic relocation.
- [x] **8. Exploration.** Ride, discover destinations, fast travel, visit settlements and face roaming encounters.
- [x] **9. Local readiness checks.** Exercise the field and castles under load, measure network and display costs, inspect the HUD, review telemetry and run regression tests.

The local checks use a software WebGPU adapter, emulated touch and a simulated controller. Physical phone, tablet and desktop GPU checks remain open. The [official release](Deploy.md#open-world-rollout) enables Eternal travel by default. The release check reports the running server’s `openWorld` value.

## Recovery checks

Use `npm run test:integration -- --database` to exercise the [PostgreSQL recovery scenarios](../tests/frontier.postgres.test.ts) on disposable data. They race overlapping claims and replay requests after restart. A failed move must leave the original plot reserved. An interrupted group payout must leave either the entire eligible group unpaid with the checkpoint intact, or the whole payout committed once. Replaying a receipt must never award a second copy.

For a faster check after changing a rule, run `node --import tsx --test` with the affected files.

- [Construction](../tests/sim.frontier-construction.test.ts) checks builder handoffs, saved damage, repair order, hero builds and relocation.
- [Battlefields](../tests/sim.frontier-battlefields.test.ts) checks simultaneous fights, breaches, bosses and the owner's reconnect window.
- [Repeated losses and travel](../tests/sim.frontier-stress.test.ts) checks retained designs, paid reclaims, large formations and discarded chunks.
- [Defeat recovery](../tests/server.castles.test.ts) checks that a lost database reply releases defenders with a single loss record.
- [Interrupted writes](../tests/server.siege-recovery.test.ts) check a lost payout reply, an emergency repair and a stale checkpoint against a newer save.
- [Rebuild preview](../tests/client.frontier-rebuild.test.ts) compares the preview to the server's quote and checks blocked footprints, missing builders and price limits.

## Local playthroughs

Use Node.js 24, `npm run db` and `npm run build` first. The following commands create loopback servers and disposable accounts. Leave production credentials out of the environment. The browser cases require Chrome with WebGPU. On a headless test machine, `DEBUG_WEBGPU=swiftshader` selects the software adapter. Add `WEBGPU_CAPTURE=1` for composited world screenshots on this adapter. Allow extra time for rendering. Use an `OUTPUT` path under `.artifacts/` for screenshots.

Run each command separately for a fresh world. For example, the castle at the crossroads in the simultaneous siege scenario covers the first Key coffer in the village quest.

| Command                                   | Scope                                                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `npm run test:frontier`                   | Two guests through Rowan, local routes, shared claims, land guide, party privacy and a return visit                    |
| `npm run test:castle`                     | A new Huntress lines up two ballistas, cancels, buys walls and checks the blueprint and wallet after travel            |
| `npm run test:treasure`                   | Finish a staged seal collection and use a Cartographer’s table to find treasure                                        |
| `npm run test:estate`                     | A seeded guest lowers a bridge, opens a gate, displays gear, collects income, repairs and demolishes                   |
| `npm run test:roads`                      | Mounts, settlement trade and waypoint return                                                                           |
| `ALL_VILLAGES=1 npm run test:expedition`  | Staged arrivals at six villages and a three-stone shrine                                                               |
| `npm run test:circuit`                    | A rider at Thornmere takes the first gate, dismounts and checks that Starlight still needs six times                   |
| `npm run test:chime`                      | A guest keeps the Key seal on reconnect, finishes The Last Chime and runs Windmill Dash on the Frost elk               |
| `npm run test:siege`                      | A live defense, cash-out and private results                                                                           |
| `UNGUARDED=1 npm run test:siege`          | A bare core falls in wave one, the defender pays full price to reclaim it, and History distinguishes loss from a clear |
| `REBUILD_AFTER_LOSS=1 npm run test:siege` | Lose a two-wall castle, reclaim the core, inspect the layout in place, cancel, then confirm and pay both builders      |
| `npm run test:reinforcements`             | A browser owner and a second party on a network client verify separate spoils and payments                             |
| `npm run test:strongholds`                | Two owners start distant sieges, cash out at the same time and return to check separate rewards and records            |
| `npm run test:respite`                    | A browser helper joins after wave one and sees both clocks during owner reconnect, with no back pay                    |
| `npm run test:fieldpad`                   | Simulated controller input for mounted guides, siege difficulty, building, undo, payment and return to keyboard        |
| `npm run test:fieldtouch`                 | Emulated phone and tablet sizes, safe areas, resident, mounts, placement and backing out of a siege                    |
| `npm run test:browser`                    | Standard game flows including controller focus, mobile layouts and graphics settings                                   |
| `npm run test:integration`                | The wider suite including disposable PostgreSQL and Redis tests                                                        |

The [operations dashboard](Operations.md#investigate-a-game) separates investment already lost from current outgoings. Count only once for a committed castle result, even if a receipt is delivered twice. The construction, travel, siege and exploration constants live under [frontier content](../packages/content/frontier).
