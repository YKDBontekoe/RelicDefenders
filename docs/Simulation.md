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
- [Companion forms](../packages/sim/companions.ts) follow the [catalog](../packages/content/forms.ts), which also holds every number. A partner answers its hero's hits, casts, dodges and wounds. Shared damage code reaches it through a small [registry](../packages/sim/reactions.ts), which keeps the imports in one direction. A ranger owns one post on the field until it ends, its hero leaves or the deck changes. The public part of the post travels in the optional `petPost` field of its player. Forms rest between waves and in weapon-only modes such as Survival. Follow the existing rows when adding a species.

## Wave density

The [shared wave plan](../packages/content/assault.ts) powers the mission briefing and the server's spawn queue. Multiply the activity's duration by its pace, then increase that base by 23% for each additional participant. Round to the nearest whole troop with a minimum of eight. Apply the count factor and round again. The forecast excludes bosses and encounter summons.

| Difficulty     | Count | Troop HP | Troop damage | Extra troops per pack | Heartstone HP |
| -------------- | ----: | -------: | -----------: | --------------------: | ------------: |
| Normal         |    3× |    0.50× |        0.48× |                     0 |          100% |
| Hard           | 3.55× |    0.74× |        0.62× |                     2 |           90% |
| Nightmare      |  4.2× |    0.94× |        0.73× |                     3 |           80% |
| Inferno        |  4.9× |    1.07× |        0.80× |                     4 |           70% |
| Chaos          | 5.75× |    1.14× |        0.83× |                     4 |           60% |
| Apocalypse     |  6.5× |    1.40× |        0.94× |                     4 |           50% |
| Numbered Rifts |  7.5× |    1.70× |        1.05× |                     5 |           45% |

Troop factors apply to [base enemy stats](../packages/content/enemies.ts) before party, elite, region, wave and numbered Rift adjustments. [Stage pressure](../packages/sim/density.ts) keeps increasing in numbered Rifts while count stays bounded. Boss health, boss count and guaranteed drops follow the existing encounter rules. A solo Emberfall Keep opener ranges from 147 troops on Normal to 319 on Apocalypse and 368 in Rifts. Packs start at five before the extra troops of each rank.

[Preparation](../packages/sim/waves.ts) regenerates a deterministic forecast when the roster changes. Outdoor columns rotate among gates and split across opposite lanes. Starting on Nightmare, one in five packs can attack three gates at once. Grunts, armored leaders, runners and ranged support alternate according to the available roster. The first pack starts eight ticks into combat. Every sixth interval brings the next group forward. Indoor maps retain their authored lane formations. The regular queue waits at 220 live enemies so encounter reinforcements can use the remaining slots up to 240. Due enemies remain queued until space opens. A siege beast shortens its firing range after each volley once the column ends, preventing a repair station and distant mortar from keeping a wave alive indefinitely.

Every third wave is a [horde](../packages/content/assault.ts), or the wave before it when a boss is due. It sends at least 540 troops. The first 22% use the ordinary schedule and the rest arrive in the last 24 seconds of the dispatch time. The regular queue then waits at 400 live enemies and the limit is 420. `worth` is the ordinary count divided by the horde's count. Health, damage, gold, loot and elite core drops of each troop scale with it, health and damage also with the fixed shares in `horde`. XP scales with it and is then doubled. Challenges and the bestiary count every body. Boss hunts, Indoor sieges and the Open World switch hordes off in the mode table.

[Kill credit](../packages/sim/rewards.ts) uses the reciprocal count factor for ordinary XP, gold, fractional mana and random essence and gear chances. Each player keeps their mana remainder privately. A tolerance of 10⁻⁸ prevents fractional credits from losing one mana at integer boundaries. Gold accumulates until the grant is banked, then rounds once. The [wave budget](../packages/progression/economy.ts) uses the scheduled duration, wave position, rank and activity. Later waves and the finish carry more value. Bestiary counts and kill achievements still track actual defeats. Encounter summons grant no additional kill drops. [Density tests](../tests/sim.density.test.ts) exercise all outdoor lanes, every rank, the active cap and budget, snapshot isolation and lossless packed updates. See the [performance guide](Performance.md) for before-and-after measurements.

[Heartstone health](../packages/content/modes.ts) uses the resolved activity's starting HP plus 70 per region index. Multiply that total by the difficulty percentage and round once. Normal through Apocalypse use 100%, 90%, 80%, 70%, 60% and 50%. All numbered Rifts use 45% as enemies continue to scale. Every objective starts with the same full value, including on entry to a new Expedition or Raid region. Party changes never replenish health. Survival has no Heartstones. Headquarters is unchanged.

## Follow one tick

The [room clock](../apps/server/timestep.ts) schedules 30 fixed steps per second against monotonic deadlines. It runs up to five steps after a stall and discards excess wall time. Every simulated step still takes 1/30 second. Positions use metres, positive Y points up and yaw is measured in radians from positive Z. A normal network update covers two ticks. The browser presents at display refresh.

A mission with no connected participants in play does not advance. A finished or disposed mission also stops. During maintenance the room can hold the first ready check while movement continues.

| Order | Work                                                                                                                                                                                                                             | Why the order matters                                                                                                             |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Increment the tick, [advance lifts](../packages/sim/lifts.ts), expire notices, check readiness and [spawn due enemies](../packages/sim/waves.ts).                                                                                | The opening step of combat can already advance the wave clock.                                                                    |
| 2     | Run due delayed actions in queue order.                                                                                                                                                                                          | Barrages and windups can resolve before this tick's movement.                                                                     |
| 3     | For each participant in play, advance [member timers](../packages/sim/party.ts), consume one input, resolve [movement](../packages/sim/move.ts), then handle firing and interactions.                                            | A frame acknowledges one sequence number. A backlog never buys extra movement.                                                    |
| 4     | In combat, update [zones and map hazards](../packages/sim/encounters.ts). In combat and training, run [defenses](../packages/sim/defenses.ts), [projectiles](../packages/sim/weapons.ts), then [enemies](../packages/sim/ai.ts). | An enemy killed by a projectile cannot attack later that tick. Summons created during the AI pass first act on the next pass.     |
| 5     | In combat and training, resolve recovery. Sweep expired entities in every phase.                                                                                                                                                 | A revive can count before a wave closes.                                                                                          |
| 6     | In combat, resolve defeat, continuation, a new preparation phase or victory.                                                                                                                                                     | A destroyed Heartstone takes precedence over clearing the last enemy. Pending spawns, portals and corpses can keep the wave open. |

The [input queue](../packages/sim/input.ts) accepts up to six frames with increasing sequence numbers. It absorbs short jitter. At capacity or after four missing steps it discards redundant samples, keeping button transitions and the latest aim and steering. Overflow evicts a repeated sample first, then the oldest transition if all six are distinct. Idle aim samples cannot delay a stationary player's next shot. During continuous movement the short buffer stays in place until consumed. Dropping a steering sample on a timer can introduce an extra correction mid-turn.

After six ticks without input the server stops movement and firing. A timeout preserves the last press for jump, dodge, slide, traversal and Use until an actual release arrives. Reconnecting clears the queue, timing, held flags, sequence, last shot and resident conversation. See the [stalled input checks](../tests/input.jitter.test.ts).

[Discrete commands](../packages/sim/actions.ts) run when accepted, outside the movement queue. Duplicate request IDs replay the cached outcome, including a rejected command.

The [interaction pass](../packages/sim/interactions.ts) checks downed allies, drops, lifts, switches and caches in that order. In Headquarters, a throne or resident can offer a prompt afterward. A single press can use only one target. A conversation requires a fresh proximity and line-of-sight check when the service runs.

## Readiness and victory

The [wave controller](../packages/sim/waves.ts) counts connected players who have not extracted. The first ready vote starts the server clock in preparation and after the final clear. Removing the last vote resets the clock to `-1`. A vote carries the wave number and phase. A delayed preparation vote cannot finish a mission. Only a fixed step can advance an active vote. Unanimity skips the remaining ticks, otherwise the timer runs to zero. A first-wave raid must also meet its minimum party size.

After a successful final wave, the simulation enters `postmatch` and queues one victory grant per participant. It clears projectiles, delayed attacks and hazards. Players can move, operate traversable map controls, refresh equipment and manually collect their own drops. Regional travel places outstanding personal drops at the new arrival point without changing the rolls. The final vote advances to `victory` without settling again. Extraction by the last participant skips the vote. See the [ready tests](../tests/sim.ready.test.ts).

## Boon drafts

Modes with a `boonEvery` [rule](../packages/content/modes.ts) owe each remaining member one draft when a matching wave closes. [Boons](../packages/sim/boons.ts) uses a keyed stream with the member, the number of boons held and the boon ID, so a draft consumes no combat or spawning draws. The offer and the boons held live in private state. A `boon` action is accepted only in preparation and only for an ID in the sender's open offer. Stat boons are merged into every hero in the deck and that member's standing defenses. Other effects run where the event resolves, such as `hurt`, `cast`, `hit` and the wave close. Nothing is written to a profile.

Boons marked `journey` enter the pool only on an Expedition, so Endless Rift drafts keep their odds.

`rotateBosses` replaces the local boss with a seeded schedule built from the mission seed. Rebuilding a forecast repeats the same boss. `waveBoss` is sent only when the coming boss is foreign to the map. A cache echo is marked explicitly on its spawn event, so a scheduled visitor keeps full health and full boss credit.

## Expedition routes

The [route](../packages/sim/route.ts) of a mode with `route: 'journey'` draws one region at a time from its own seeded stream. The public `journey` field holds the stops, the path taken, the finished regions, live votes and the tick at which voting closes. A stop lists the stops it leads to. Boss gates carry the next region and use the same danger and reward as Raid routes.

A `route` action votes and carries the wave number, so a late vote cannot move the party twice. One voter alone commits at once. A party commits when everybody has voted or readied, or 20 seconds after the first vote. Ready flags are cleared on arrival so nobody misses the shop. A forced start without votes takes the leftmost stop. The last region has a single gate, taken without a vote.

[Stops](../packages/sim/stops.ts) settle shared effects once on arrival and give each member a private `stop` with wares or an encounter. A `deal` action answers it during preparation only. The server rolls every chance and rechecks the price. Merchant stock, wagers and burdens use keyed draws per member, so one player's answer cannot change another's. Burdens are stat penalties merged beside boons. Nothing is written to a profile. The numbers and wording live in the [journey catalog](../packages/content/journey.ts). See the [journey tests](../tests/sim.journey.test.ts).

## Shared defenses

All connected living members of a mission can maintain permanent defenses. The [build handler](../packages/sim/defenses.ts) validates the current location, tier, branch and acting player's funds before spending. The first upgrade changes the tier, invalidating a simultaneous quote. Repairs use the interacting hero's rate, charge once and restore full HP. The original structure retains its builder, hero, damage and report throughout relocation and upgrades. Only the builder can sell. Each payer's construction and upgrade investment receives its own rounded refund. See the [cooperative defense tests](../tests/sim.coop.test.ts).

## Trace a hit

Start with [hit](../packages/sim/damage.ts) when damage, a kill or a damage report looks wrong.

1. Check target life, attack depth, remaining hit budget, positive power and boss introduction immunity. A valid contact spends budget. Secondary hits share that budget.
2. Roll critical chance only at depth zero. Apply critical, weak-point, elite and boss multipliers, then resistance, existing statuses and shatter. Resolve facing and shields, update breakable parts, then apply armor and encounter-specific reductions.
3. Apply primary hit scaling and execution eligibility. Round and cap at remaining HP. A boss cannot skip the next phase threshold. A capped hit of zero stops here.
4. Subtract HP and record actual damage, assists, proficiency and resource gains. Check interrupts. Reserve the first confirmed contact for a connected player's weapon or spell, even when ordinary visual effects are crowded out.
5. Apply statuses to a survivor. Pack [impact data](../packages/content/impact.ts) after changes to guard and casting state. A lethal hit cancels the cast, emits the death event and credits the kill. Secondary chains, fragments, echoes and critical effects consume the remaining budget.

Preserve multiplication order, random draws and event order. A reordered calculation can cross a rounding boundary. A moved random draw can change the rest of its combat or spawn sequence. Client aim and muzzle effects can predict a shot, while damage feedback comes from a confirmed contact.

The [mission streams](../packages/sim/streams.ts) give each equipment, secondary reward and carrier draw a domain, purpose, recipient, event and index. Use a stable enemy serial, wave or cache event. IDs for receipts use a separate counter. The live server supplies a fresh key for every attempt. Only standalone simulation uses a deterministic replay source. The [stream proof](../tests/sim.streams.test.ts) compares all public ticks with zero, one and five copies per drop.

## Entity and reward lifetime

[Arena](../packages/sim/arena.ts) owns mutable entities and their public views. Use its insertion methods to register foes, structures and shells. Mark an entity dead or expired during an update so later systems can skip it. The sweep compacts private entries and public views together at the tick boundary, preserving survivor order. Reset shots and delayed work together when changing waves or replacing training targets. Region changes also clear towers. During an ordinary wave transition the final contact and kill remain visible until expiry even though the next preparation phase has started. Dispose the mission to free its physics world.

[Status timers](../packages/sim/timers.ts) count down once per participating seat or living foe. Clear an expired source before testing whether its effect should pulse. Keep absolute deadlines such as the next cast, stacked charges and movement-only counters separate. For example, a paused boss windup retains its warning until the cast resumes.

Fix the run ID, seed, day, roster order and input schedule to replay a scenario. Solo loot uses the mission stream until a teammate joins. Each multiplayer seat then uses a stream derived from the seed, run ID and player ID. It survives disconnects and departures.

[Reward rules](../packages/sim/rewards.ts) keep drops and pending earnings private. The server orders the unobstructed private drops within 3.5 metres by camera direction and distance. An interaction can name one drop or explicitly collect up to 24 nearby items. Each item must be in reach. The pickup path rechecks ownership, three-dimensional distance and the line of sight from the hero. An expired ID cannot consume the next item. Ordinary pickups can bank immediately. Risk modes hold loot until a checkpoint, extraction or victory. A loss there keeps only the protected item from the unbanked loot. The room drains grants into the [settlement queue](../apps/server/settlements.ts) and limits each player's secured totals to confirmed writes. See [replication](Replication.md) for private deltas and reconnect baselines.

## Verify a change

Use the [ready tests](../tests/sim.ready.test.ts) for vote changes, countdowns and post-match transitions. The [cooperative defense tests](../tests/sim.coop.test.ts) cover payer and builder permissions, stale upgrades and disconnections. Use the [state tests](../tests/sim.state.test.ts) to check compaction, Daily resolution and weapon timing. Use the [combat tests](../tests/sim.combat.test.ts) to isolate a hit, and the [encounter tests](../tests/sim.encounters.test.ts) to exercise warnings and boss phases. Compare [golden traces](Golden.md) before and after a refactor. Use `npm test` for full mission outcomes. For changes to delivery or rewards, build the client and run `npm run test:integration` with the [local services](CodeQuality.md).

## Defense shots

[Flight rules](../packages/sim/flight.ts) set how fast a defense's shot travels: 18 m/s for the Siege cannon, 40 m/s for the Ballista and 50 m/s for the Bolt turret. A Mortar shell hangs for 0.8 to 1.2 seconds across its base range and climbs higher on longer shots. Damage is dealt on arrival. Each shot aims where a walking foe will be, following its lane around bends and stopping at the Heartstone. A Mortar aims up to 3.5 metres behind that point so the blast still catches its target and covers the pack behind.

The cannonball is a server projectile. It flies level and bursts on the first foe, hazard or wall in its way. Bolts and mortar shells are timed effects, so a battery of turrets adds no projectile traffic. A bolt whose target dies first strikes a foe within 2 metres of its landing point or is lost. Beams, lightning, drones, flame and the short drop of the Ceiling volley still land at once.

## Loot on the ground

`spread` in [rewards.ts](../packages/sim/rewards.ts) lays the items from one enemy, or the haul that follows a player to the next region, up to 2.9 metres around the landing point. The first stays in the middle, and after twelve the spots repeat. An item whose spot is behind a wall, off a ledge or out of walking reach stays in the middle. The layout uses no random numbers. The client chooses the item closest to the crosshair and sends its ID with the press. The room still checks ownership, distance and a clear path.

## Defense cores

[cores.ts](../packages/sim/cores.ts) owns a player's core for the run. It is on the ground, in hand or inside one tower. The ground and hand states live in the owner's `PrivateState.core`, and the power stays hidden until the core has worked once. A working core is public as `Tower.core`, because everyone has to defend it. Pickup adds no shared effect, so a private find cannot shift entity IDs in an otherwise identical battle.

Drops and rifts draw from their own `core` [random stream](../packages/sim/streams.ts). Each death reports its killer to `feedCores`. Charge is measured against the weight of the wave, so a dense wave does not fill a core faster than a sparse one. A grade change refits the tower and keeps its share of health.

Elites look for a core within reach after a taunt and before ordinary targets. One that makes no contact for ten seconds returns to its lane. Rift hunters count as bonus spawns and carry no loot. One that falls within reach of the core adds a fixed charge. Their health and the damage elites deal to the core's defense are set per difficulty, because troops are much weaker on the lower ones.

Sealing uses the pickup receipt path and banks at once, even in a risky run. Defeat and leaving mid-battle turn the core into its shatter grade in the next settlement. A victory or extraction keeps it. Run [the core tests](../tests/sim.cores.test.ts) after changing any of these states.

A named core skips all of these states. `rollUnique` draws once per player when a boss falls and [rewards.ts](../packages/sim/rewards.ts) banks it through the pickup path in the same tick. The snapshot then carries `relic` with the finders and the spot for nine seconds, so every client can show the same reveal. The [named core tests](../tests/sim.uniques.test.ts) cover the odds and all ten powers.

## Mastery moves

[The catalog](../packages/content/techniques.ts) holds the name, text, cooldown and charge of one move per weapon. [The rules](../packages/sim/techniques.ts) hold what each does. `buildHero` turns the saved `practice` of each equipped weapon into a step from 1 to 5. The field is optional, so an old save needs no migration.

`practiceWeapons` credits practice when a wave is cleared, split by the damage each weapon did. The amount depends on the wave count and rank, never on how much damage that was. Weapons that did under a fifth of a fair share earn less, so a bystander learns nothing. A risky run that is lost loses its unbanked practice with the rest of its earnings.

`technique` runs once per input tick before the ordinary attack. It returns the same input with the buttons removed that the move has taken over, for example while a hammer is in the air. A press starts the move, a held move charges or steers until release, and `Hero.again` counts down while a second press is possible. `Hero.rest` is the cooldown of each weapon slot. A mastered move holds two uses, so its rest can run to twice the cooldown. `moveUses` reads how many are left. Swapping weapons, changing hero or going down ends whatever the move was doing.

Damage is a multiple of one ordinary hit and keeps the weapon's element, critical chance and skills. Thrown weapons fly by their own `Shell.step`. The client gets `technique` with a weapon ID on effects and projectiles and draws them in [techniques.ts](../apps/client/render/core/techniques.ts). `lastShot.technique` keeps a move out of the client's prediction of the ordinary trigger.

## Boss powers

[The catalog](../packages/content/powers.ts) holds the name, text and numbers of one power per boss. An item carries it through `Gear.unique`, so nothing extra is saved and older items have theirs. `buildHero` puts the boss ID on a weapon or relic as `power` and lists worn powers in `HeroBuild.powers`. Joining with a power in the wrong kind of slot is refused.

[The rules](../packages/sim/powers.ts) fill the hooks in [reactions.ts](../packages/sim/reactions.ts) for kills, weak points, blocks, wounds and swings. Dodges, landings, casts and defenses call them directly. Each strike has its own hit budget, drops bonuses that multiply hits and is marked as an echo, so a power cannot set off another power or itself. Every power also rests or spends something its owner had to do. Keep both limits when you add one, because a horde puts hundreds of enemies in reach.

`PrivateState.powers` gives the active hero's powers to their owner, with the tick each is ready and what it has stored. An effect that came from a power carries its boss ID in `power`. The client draws those in [powers.ts](../apps/client/render/core/powers.ts). Run [the power tests](../tests/sim.powers.test.ts) after a change and compare the [balance table](Balance.md#boss-powers).

## Movement handling

The `handling` values in [move.ts](../packages/sim/move.ts) set how a hero speeds up, coasts and carries momentum. The server and local prediction share them, so change them in one place and rebuild both.

- Steering up to normal speed is quick. Releasing the stick coasts for about a third of a second. Aiming on foot stops firmly.
- Speed above the normal pace fades after a dodge, slide or air dash. Only speed along the stick counts and the slide speed caps it, so chained moves cannot build speed without limit.
- A slide turns up to 0.07 radians per tick and never gains speed from turning.
- A slide gains speed downhill, up to 16.5 m/s, and lasts to the bottom while the stick is held. It loses speed uphill. Running and jumping ignore slopes.
- A hero falls with 30 m/s² and rises with 24. Jump height depends only on the rise.
- A jump, dodge or slide pressed too soon waits up to five ticks in `early`. Only the latest press waits. The press that catches a ledge is spent there.

The [movement tests](../tests/sim.movement.test.ts) cover each rule.

## Late input

When no input arrives, the room repeats the last one for up to six ticks and then stops the hero. Those steps are a guess. [Catch-up](../packages/sim/catchup.ts) keeps the body from before the first guess. If the missing input arrives within 20 ticks, the room restores that body and replays the real steering, so the result matches what the player already saw.

- Each replayed step spends one guessed tick. A backlog can never move a hero further than the elapsed time allows. Unspent ticks lapse at one per second.
- Only steering replays at once. A button change waits for a full tick, where it can fire a weapon or start a skill. Damage dealt or taken during the gap stands.
- A dash, lift, knockback, visit, respawn or disconnection cancels the rewind.
- If fewer inputs arrive than were guessed, the guess stands. A slow browser keeps full speed.

Run `node --import tsx --test tests/input.jitter.test.ts tests/connection.test.ts`. The second file plays a mission through simulated delay, jitter, stalls and clock drift on a virtual clock.
