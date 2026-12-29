# Simulation

A [Mission](../packages/sim/index.ts) owns one authoritative run. The server supplies a validated configuration, a day for featured rewards and each player's [combat build](../packages/progression/build.ts). The simulation accepts movement frames and discrete commands. It returns a public world, one private view per player and a queue of reward grants. Database writes and network delivery belong to the [room](../apps/server/rooms.ts).

## Find a rule

[types.ts](../packages/sim/types.ts) keeps a single import path for callers. Edit the [input and command schemas](../packages/sim/schemas.ts), [build types](../packages/sim/builds.ts), [public and private views](../packages/sim/views.ts) or [loot, grants and reports](../packages/sim/grants.ts) at their definitions. The simulation validates a command against the current seat and mission before mutating state.

The [mode table](../packages/content/modes.ts) sets room size, wave pacing, boss intervals, health, Defense Units and rewards. The chosen mode stays in the run configuration. Use it for records, admission and Daily victory credit. The resolved activity in `Arena.activity` supplies combat rules, including the underlying activity’s loot risk. A Daily Expedition still visits three regions and uses Expedition checkpoints. A boss interval of zero means only the last wave has a boss. A wave limit of zero means there is no final wave.

[CatalogTable](../packages/content/ids.ts) requires a row for every named ID. After appending the identity and catalog entry, let TypeScript identify any missing handlers. Rebuild both peers after changing shared rules.

- [Defenses](../packages/content/defenses.ts) declare targeting traits and the support upgrade path. The [activation table](../packages/sim/defenses.ts) selects a service pulse, projectile volley or another attack. An Iron wall uses support upgrades but still strikes enemies.
- [Enemy tactics](../packages/sim/ai.ts) select ordinary attacks, specials and active conditions. The [enemy catalog](../packages/content/enemies.ts) controls armor, interruptions and targeting. Match the reach and timing of a new windup to its impact. Use `purposeKind` to resolve the attack and `cueKind` to [draw its warning](Replication.md#protocol-7-and-display-labels). Only the display text changes when a label is translated.
- [Encounters](../packages/sim/encounters.ts) dispatch region hazards and boss events separately. A boss visiting another region uses its own warning, radius, counter and impact on the host’s terrain.
- [Ability and companion handlers](../packages/sim/abilities.ts) receive the selected targets after resource checks and cooldowns. [Weapon timing](../packages/content/weapons.ts) is shared with local prediction. Apply haste to the unrounded interval. Only the server can confirm contacts.

## Follow one tick

The [room clock](../apps/server/timestep.ts) schedules 30 fixed steps per second against monotonic deadlines. It runs up to five steps after a stall and discards excess wall time. Every simulated step still takes 1/30 second. Positions use metres, positive Y points up and yaw is measured in radians from positive Z. A normal network update covers two ticks. The browser presents at display refresh.

A mission with no connected participants in play does not advance. A finished or disposed mission also stops. During maintenance the room can hold the first ready check while movement continues.

| Order | Work                                                                                                                                                                                                                             | Why the order matters                                                                                                             |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Increment the tick, [advance lifts](../packages/sim/lifts.ts), expire notices, check readiness and [spawn due enemies](../packages/sim/waves.ts).                                                                                | The opening step of combat can already advance the wave clock.                                                                    |
| 2     | Run due delayed actions in queue order.                                                                                                                                                                                          | Barrages and windups can resolve before this tick's movement.                                                                     |
| 3     | For each participant in play, advance [member timers](../packages/sim/party.ts), consume one input, resolve [movement](../packages/sim/move.ts), then handle firing and interactions.                                            | A frame acknowledges one sequence number. A backlog never buys extra movement.                                                    |
| 4     | In combat, update [zones and map hazards](../packages/sim/encounters.ts). In combat and training, run [defenses](../packages/sim/defenses.ts), [projectiles](../packages/sim/weapons.ts), then [enemies](../packages/sim/ai.ts). | An enemy killed by a projectile cannot attack later that tick. Summons created during the AI pass first act on the next pass.     |
| 5     | In combat and training, resolve recovery and nearby automatic pickups. Sweep expired entities in every phase.                                                                                                                    | A revive or pickup can count before a wave closes.                                                                                |
| 6     | In combat, resolve defeat, continuation, a new preparation phase or victory.                                                                                                                                                     | A destroyed Heartstone takes precedence over clearing the last enemy. Pending spawns, portals and corpses can keep the wave open. |

The [input queue](../packages/sim/input.ts) holds six frames. It rejects stale sequence numbers and drops the oldest queued frame on overflow. When the queue empties, held input can continue for up to six ticks after the last accepted frame. Reconnecting clears the queue, sequence, last shot and resident conversation. [Discrete commands](../packages/sim/actions.ts) run when accepted, outside the movement queue. Duplicate request IDs replay the cached outcome, including a rejected command.

The [interaction pass](../packages/sim/interactions.ts) checks downed allies, drops, lifts, switches and caches in that order. In Headquarters, a throne or resident can offer a prompt afterward. A single press can use only one target. A conversation requires a fresh proximity and line-of-sight check when the service runs.

## Trace a hit

Start with [hit](../packages/sim/damage.ts) when damage, a kill or a damage report looks wrong.

1. Check target life, attack depth, remaining hit budget, positive power and boss introduction immunity. A valid contact spends budget. Secondary hits share that budget.
2. Roll critical chance only at depth zero. Apply critical, weak-point, elite and boss multipliers, then resistance, existing statuses and shatter. Resolve facing and shields, update breakable parts, then apply armor and encounter-specific reductions.
3. Apply primary hit scaling and execution eligibility. Round and cap at remaining HP. A boss cannot skip the next phase threshold. A capped hit of zero stops here.
4. Subtract HP and record actual damage, assists, proficiency and resource gains. Check interrupts. Reserve the first confirmed contact for a connected player's weapon or spell, even when ordinary visual effects are crowded out.
5. Apply statuses to a survivor. Pack [impact data](../packages/content/impact.ts) after changes to guard and casting state. A lethal hit cancels the cast, emits the death event and credits the kill. Secondary chains, fragments, echoes and critical effects consume the remaining budget.

Preserve multiplication order, random draws and event order. A reordered calculation can cross a rounding boundary. A moved random draw can change every later roll. Client aim and muzzle effects can predict a shot, while damage feedback comes from a confirmed contact.

## Entity and reward lifetime

[Arena](../packages/sim/arena.ts) owns mutable entities and their public views. Use its insertion methods to register foes, structures and shells. Mark an entity dead or expired during an update so later systems can skip it. The sweep compacts private entries and public views together at the tick boundary, preserving survivor order. Reset shots and delayed work together when changing waves or replacing training targets. Region changes also clear towers. During an ordinary wave transition the final contact and kill remain visible until expiry even though the next preparation phase has started. Dispose the mission to free its physics world.

[Status timers](../packages/sim/timers.ts) count down once per participating seat or living foe. Clear an expired source before testing whether its effect should pulse. Keep absolute deadlines such as the next cast, stacked charges and movement-only counters separate. For example, a paused boss windup retains its warning until the cast resumes.

Fix the run ID, seed, day, roster order and input schedule to replay a scenario. Solo loot uses the mission stream until a teammate joins. Each multiplayer seat then uses a stream derived from the seed, run ID and player ID. It survives disconnects and departures.

[Reward rules](../packages/sim/rewards.ts) keep drops and pending earnings private. Ordinary pickups can bank immediately. Risk modes hold loot until a checkpoint, extraction or victory. A loss there keeps only the protected item from the unbanked loot. The room drains grants into the [settlement queue](../apps/server/settlements.ts) and limits each player's secured totals to confirmed writes. See [replication](Replication.md) for private deltas and reconnect baselines.

## Verify a change

Use the [state tests](../tests/sim.state.test.ts) to check countdowns, compaction, Daily resolution and weapon timing. Use the [combat tests](../tests/sim.combat.test.ts) to isolate a hit, and the [encounter tests](../tests/sim.encounters.test.ts) to exercise warnings and boss phases. Compare [golden traces](Golden.md) before and after a refactor. Use `npm test` for full mission outcomes. For changes to delivery or rewards, build the client and run `npm run test:integration` with the [local services](CodeQuality.md).
