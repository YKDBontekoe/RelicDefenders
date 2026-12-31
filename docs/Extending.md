# Extending Relic Defenders

Start with the [contributor guide](../CONTRIBUTING.md) and a focused regression. The recipes below describe the current implementation. Several catalog positions have meaning outside their defining array.

[Defense](#defense) · [Weapon](#weapon) · [Enemy](#enemy) · [Ability](#ability) · [Mode](#mode) · [Region](#region) · [Forge operation](#forge-operation) · [Save field](#save-field) · [Wire message](#wire-message)

## Check compatibility first

**Keep every published ID attached to its original meaning.** Check the reserved IDs in the [enemy](#enemy) and [region](#region) recipes before appending entries. For an array indexed by ID, give the new entry's index a name in [ids.ts](../packages/content/ids.ts). Use that constant for dispatch, comparisons and membership tests. The [content entry point](../packages/content/index.ts) re-exports the catalogs. Room, slot and appearance IDs live in the [progression catalog](../packages/progression/catalog.ts). See [stable IDs](decisions/stable-ids.md) for the compatibility rationale.

**Register the behavior with the ID.** For example, adding a new `DefenseId` makes `npm run typecheck` report a missing entry in `activations`. Add a row keyed by the new constant. A `CatalogTable` checks that every named ID has an entry. Exercise the new ID in a test to catch a handler wired to the wrong catalog position.

**Pin each new skill branch before release.** Append its first free skill ID to the matching array in `branchStarts` in [skills.ts](../packages/progression/skills.ts). For a shared discipline, assign its root ID in `sharedRoots` and give that ID a summary in [skillPaths.ts](../apps/client/ui/skillPaths.ts). Compute the first free ID from the end of the **entire** released tree. For example, with 1,258 published nodes, a new defense could take 1258–1269, a weapon 1270–1279 and an ability 1280–1291. The order can differ from the order in which the factories run. Keep each range contiguous. Unpinned draft branches share the tail and can move relative to one another.

**Append gear effects after the last effect**, including any signatures. A boss template stores its exact `signature` ID in [uniques](../packages/progression/catalog.ts). Leave a new ordinary effect out of those references. Verify that ordinary loot can roll the effect, that the forge can extract and imprint it, and that boss signatures remain locked.

1. Compare [catalog identities](../tests/golden.ids.json) with the parent revision. Preserve saved keys, branches, parents and exclusions. Exercise an existing hero and saved loadout through equip, restore and refund.
2. Run `validateContent` and [validateProgression](../packages/progression/verify.ts). Check schema bounds and defaults for shorter saved arrays. When adding a branch, verify the expected count, connectivity and spacing for every class in the [skill map tests](../tests/skillPaths.test.ts).
3. For simulation changes compare the first differing tick in the [golden traces](Golden.md). Preserve random draw order, arithmetic order and the [tick sequence](Simulation.md) during a refactor. Explain any intentional baseline changes in review.

Run a focused file from the root with a command such as `node --import tsx --test tests/sim.combat.test.ts`. For source changes run `npm run check` and `npm run build`. Document new exports with JSDoc covering units, invariants and failures where applicable. Follow [Code quality](CodeQuality.md) for integration and Chrome prerequisites. Rebuild and restart both peers together when the [shared revision](../scripts/revision.ts) changes.

## Defense

1. Append a named record in [defenses.ts](../packages/content/defenses.ts). Set `classId`, mana cost, shared DU, attack interval in ticks, range and footprint radius in metres, arc in degrees, attachment surface and blocking behavior. Add a matching `chassisHeight` in [props.ts](../packages/content/props.ts) and check that the resulting collision box has a finite height.
2. Pin the 12-node blueprint branch. Check `createWeb` and `unlocked` in [skills.ts](../packages/progression/skills.ts). The first four native defenses seed a hero's slots. Reach the new branch from another class and equip it. Check proficiency on both a [fresh profile](../packages/progression/profile.ts) and an [older save](../packages/db/storage.ts).
3. Set the targeting traits and register the handler in `activations`. Pair [placement checks](../packages/sim/build.ts) with [construction, upgrades and targeting](../packages/sim/defenses.ts). Check support, air, hidden and line-of-sight rules. Select the specialization at tier three and the evolution at tier five. Keep [preview ranges](../apps/client/play/defensePlacement.ts) and [model motion](../apps/client/render/defenses/defense-motion.ts) aligned with the placed tower. A move after a hero swap must retain the original builder’s stats.

**Verify** both branches and every evolution in [controlled combat](../tests/golden.combat.ts). Check an occupied footprint, insufficient DU, a second player attempting a sale and relocation at max tier. Give the defense two core powers at the end of [twists.ts](../packages/content/twists.ts), with a `TwistId` and a handler each, and add it to `helperDefenses` in [cores.ts](../packages/content/cores.ts) if it rarely lands the last hit. A new boss also needs a named core in `uniqueRows`, in boss order. Inspect the firing wedge on the map and in 3D. Run [pose tests](../tests/art-fortifications.test.ts) and [render budget tests](../tests/sim.render.test.ts).

## Weapon

1. Append a [weapon](../packages/content/weapons.ts) and pin its ten skill nodes. Check [impact packing](../packages/content/impact.ts). The five-bit field keeps codes 15–18 for defense, spell, pet and environment. Weapon IDs 15–27 use codes 19–31. Test round trips for each source and use the [wire recipe](#wire-message) before exceeding this capacity.
2. Trace the weapon through [class affinity](../packages/content/classes.ts), [loot selection](../packages/progression/loot.ts), proficiency, the skill web and [purchase and order validation](../packages/db/validation.ts). Set reload and fire intervals in ticks. Zero ammo means no magazine.
3. Keep timing and dispatch consistent. The catalog sets `melee` for ranges below six metres, which changes alternate fire timing. [Server firing](../packages/sim/weapons.ts) uses `projectilesByWeapon` to choose the attack. Register `null` for melee or a projectile handler for ranged fire.
4. Match both triggers in [local trigger prediction](../apps/client/play/trigger.ts). For reloads, add the active hero's bonus to the current slot's `PrivateState.weaponReload` bonus. Check [both slots after a swap](../tests/client.reload.test.ts). Record `lastShot` on discharge. Drawing, guarding and remote detonation have separate feedback. Update the [weapon model and muzzle](../apps/client/render/actors/weapons.ts) and check [audio cues](Audio.md).

**Verify** charge and release, empty magazines, switching, reload interruption, cover and reconnect. Compare predicted and confirmed timing in [trigger tests](../tests/client.weaponsound.test.ts), check [hit feedback](../tests/client.feedback.test.ts), inspect [weapon poses](../tests/art-weapon-motion.test.ts) and run `npm run test:motion`.

## Enemy

1. Append a named `EnemyId` and an entry with that `kind` in [enemies.ts](../packages/content/enemies.ts). The training dummy keeps kind 20. The next ordinary enemy takes 21. Iterate `enemies` for display, look up individual rows with `enemyById[kind]` and add the kind to a [regional roster](../packages/content/maps.ts).
2. Keep the [packed hit family](../packages/content/impact.ts) stable. The high flag separates kinds 21–52 from existing enemies and bosses. Beyond that range follow the [wire recipe](#wire-message). Run [enemy growth tests](../tests/content.enemy-growth.test.ts) to check existing codes, [training](../packages/sim/schemas.ts) and [forecast counts](../packages/sim/waves.ts).
3. Register a `tactics` handler and set interruptibility and armor in the catalog. Set body dimensions in metres and speed in metres per second. Trace wave selection, spawn height, lane recovery and [AI](../packages/sim/ai.ts). Pair each `tell` with its resolution. Register a new windup key in [strikeNames](../packages/content/cues.ts), implement its `impacts` entry and key the warning shape to `cueKind`. For example, widening Slam requires checking the warning radius and the damaging area. Keep the warning attached so [interrupts](../packages/sim/damage.ts) can retire it.
4. Confirm that the wave forecast at the new ID is a finite count and that the training command can select both the newcomer and the dummy. Select a body in the [bestiary renderer](../apps/client/render/bestiary/bestiary.ts) and check [geometry budgets](../tests/sim.render.test.ts). For flyers, keep [spawn height](../packages/sim/spawn.ts) and [exhibit flags](../apps/client/render/world/exhibits.ts) consistent. Check discovery, kill credit and the [aim point](../apps/client/play/targeting.ts).

**Verify** targets just inside and outside attack reach, a kill during windup, blocked routes and a complete wave. Use [encounters](../tests/sim.encounters.test.ts), [combat](../tests/sim.combat.test.ts) and [lane traversal](../tests/lanes.test.ts).

## Ability

1. Append a record in [abilities.ts](../packages/content/abilities.ts) with `classId`, `ultimate` and an `icon` cell in the [ability atlas](../apps/client/ui/common.tsx). Check the sheet dimensions before allocating that cell. Pin the 12-node branch. The first four ordinary abilities and first Ultimate per class supply the [starter deck](../packages/progression/profile.ts). Test cross-class learning, [tool validation](../packages/db/validation.ts) and [deck normalization](../packages/sim/party.ts) for both slot types.
2. Register the effect in the [casts table](../packages/sim/abilities.ts). Slots 0–3 use resources, 4 uses Ultimate charge and 5 commands the pet. The catalog gives cooldowns in seconds. Convert to ticks once. Preserve owner, origin and shared hit budget for delayed attacks.
3. Carry the original Ultimate ID through delayed visual phases. The [actor pose](../apps/client/render/actors/actors.ts) and [Ultimate colors](../apps/client/render/core/ultimates.ts) use the ability’s class. The [effect dispatcher](../apps/client/render/core/effects.ts) reads the Ultimate flag. Check switching and interruption with the original caster off the field.

**Verify** insufficient resources, cooldown boundaries, repeated requests and delayed hits. [Golden spell fixtures](../tests/golden.combat.ts) start from class defaults. Add an explicit equipped case for a learned ability and keep the [coverage assertion](../tests/golden.test.ts) exhaustive. Check [skill paths](../tests/skillPaths.test.ts) for every class.

## Mode

1. Assign the next consecutive `ModeId`. [modes.ts](../packages/content/modes.ts) builds the indexed catalog with `Object.values(activities)`, which skips gaps. Add a row with explicit pacing, room size, wave and reward rules. Set `rules.waves` to `null` to inherit the map's wave count or `0` for no final wave. Add the playable choice to `modesPlay` on the [world screen](../apps/client/ui/world/activities.tsx).
2. Check [configuration parsing](../packages/sim/schemas.ts), map compatibility, `roomLimit` and minimum party size at readiness. Trace [Campaign access](../packages/progression/campaign.ts) through admission, join, proposal and travel.
3. Follow the chosen mode into [Arena](../packages/sim/arena.ts), [waves](../packages/sim/waves.ts), spawn pressure, DU, objectives, route changes and [reward risk](../packages/sim/rewards.ts). A Daily keeps `ModeId.DailyChallenge` in its configuration even when it plays another activity. Preserve that distinction when choosing which rules apply.
4. Check the summary, best-time keys, victory credit and [player handbook](Players.md#choosing-a-mission).

**Verify** minimum and maximum rosters, a late join, disconnected readiness, defeat and final reward delivery. Use [full runs](../tests/sim.runs.ts), [Campaign access](../tests/campaign.test.ts) and [room tests](../tests/server.rooms.test.ts). An opening trace alone cannot verify the final wave.

## Boon

1. Append to `BoonId` and [`boons`](../packages/content/boons.ts). Put any number used in the description in `boonRules`. The [draft panel](../apps/client/ui/hud/boons.tsx) and its [emblems](../apps/client/ui/hud/boonArt.tsx) report a missing color or drawing at type check. Use the shared gold and gem gradients so a new relic matches the set.
2. Use `stats` for a bonus read at the time of an attack. Maximum health, capacity and range are computed earlier and would need a recalculation. For other effects check `hasBoon` where the event resolves on the server.
3. Keep teammates safe from any drawback and set a limit on repeated triggers.
4. Set `journey: true` to offer it only on an Expedition.

**Verify** the effect, its limit and an exhausted pool in [the boon tests](../tests/sim.boons.test.ts). Compare `node --import tsx tests/sim.balance.ts deep` with and without `--no-boons`.

## Expedition stop or encounter

1. Append an encounter to the [journey catalog](../packages/content/journey.ts). Its last offer must be free and safe. The text for each offer is built from its numbers, so players always see the price and odds.
2. A new stop needs a `StopId`, an effect in [stops](../packages/sim/stops.ts) and an [emblem](../apps/client/ui/hud/journeyArt.tsx). The second row draws four different kinds from the pool.

**Verify** with the [journey tests](../tests/sim.journey.test.ts) and `npm run test:hud -- --journey`. Compare plans with `node --import tsx tests/expedition.balance.ts <difficulty> <seeds> <level> <party> <safe|bold|none>`.

## Region

1. Reserve an outdoor ID before expanding [maps.ts](../packages/content/maps.ts). `RegionId.Headquarters` owns map 10 in [layout](../packages/content/layout.ts), [configuration checks](../packages/sim/schemas.ts) and [reward application](../packages/progression/profile.ts). Keep that selection valid only with Headquarters mode. Update the map limit, `battlefield` lookup and [catalog checks](../packages/content/index.ts) together. Indoor sites reuse parent region IDs. Preserve historical best times and separate indoor records.
2. [Wave preparation](../packages/sim/waves.ts) uses the region ID as the boss ID. Check `BossId`, `maps[boss]` lookups and [packed hit families](../packages/content/impact.ts) together. For example, boss 11 would encode as 32, beyond the five-bit field. Resolve that collision before shipping. In [encounters.ts](../packages/sim/encounters.ts), add a `regionalHazards` entry (use `null` for no periodic hazard) and register the boss handler in `encounters`.
3. Register the playable radius in the shared layout’s `innerBounds`. [Enemy march speed](../packages/sim/ai.ts) uses this radius even on a reused layout. Follow an existing [mission](../packages/content/missions.ts) or [stronghold](../packages/content/strongholds.ts) through the shared layout. Align gates, lanes, Heartstones, switches, solids, return paths and [Scout](../apps/client/render/world/scout.ts). Check signed slopes in both horizontal axes and all switch combinations.
4. Trace the regional roster, boss phases and counters, loot materials, explicit signature, pity counters and discoveries. Review [database bounds](../packages/db/validation.ts), route choices and [Daily and featured rotations](../packages/content/index.ts). Enumerate only playable outdoor IDs. Map count changes can alter the destination for a fixed seed.

**Verify** ground routes to every assigned objective and hero crossings both ways. Exercise [paths](../tests/paths.test.ts), [outer approaches](../tests/outskirts.test.ts) and [elevation](../tests/elevation.test.ts). Inspect the [environment views](Environment.md) and complete the chapter from a disposable profile. Use `npm run test:campaign` to recheck the first unlock and reload.

## Forge operation

1. Add the operation to `CraftOperation` and any inputs to `CraftAction` in [progression types](../packages/progression/types.ts). Extend the strict [action parser](../packages/db/validation.ts) and append a [recipe](../packages/progression/collection.ts) so existing discovery keys remain stable.
2. The [craft handler](../packages/progression/profile.ts) operates on the caller's profile. Resolve all item IDs, including sacrifices, from that inventory. Put eligibility, materials, discounts and the displayed result in [previewCraft](../packages/progression/loot.ts). Keep the preview pure. Check escrow, locks, sockets and saved loadouts before destroying an item.
3. `craft` recomputes the quote and calls `pay` once before the switch. Apply the result in the new case using the supplied random stream. Wire [ForgeAction](../apps/client/ui/builds/forge.tsx) through [store.act](../apps/client/store.ts).
4. Check `requiredStation` alongside the schema. It routes forge operations to the smith by default. Salvage is the existing portable exception. Enforce access through [stations.ts](../apps/server/stations.ts). Brann’s active conversation authorizes crafting at [FacilityId.Blacksmith](../packages/content/facilities.ts).

**Verify** an unaffordable quote, changed inventory, duplicate request ID and loss of access after dismissal or disconnect. Cover [progression](../tests/progress.test.ts), [database transactions](../tests/progress.postgres.test.ts) and [resident services](../tests/server.services.ts) with `npm run test:integration`. Use `npm run test:collection` to exercise the forge in Chrome.

## Save field

1. Decide whether the value belongs to the player, one realm, an owned instance or an individual run. Trace the [schema](../packages/db/schema.ts) and [persistence guide](Persistence.md). For a realm field update [Profile](../packages/progression/types.ts) and [freshProfile](../packages/progression/profile.ts). Decide what transfers to Eternal and what resets during [season rollover](../packages/db/season.ts).
2. Trace [snapshot, readProfile and writeProfiles](../packages/db/storage.ts) together. `ProgressState` derives from `Profile` and `snapshot` carries remaining fields into JSON automatically. For a new counter, use a fallback such as `state.counter ?? 3` after spreading the stored state in `readProfile` if the default is three and zero is valid. Catalog-indexed counters are padded with zeros after checking the stored balances.
3. For a format change append one pure step to [upgrades.ts](../packages/db/upgrades.ts). A missing version means 1. The upgrade path rewrites every instance before committing the new format, including rows that normal writes skip. Test rollback and refusal of a newer format.
4. Add any SQL changes as a new [migration and journal entry](../packages/db/migrations). Leave applied scripts intact. A profile revision orders updates. It cannot tell you which historical JSON shape was written.

**Verify** a pre-change save, fresh profile, second read after mutation, failed transaction, guest upgrade, seasonal transfer and replay of an old pending grant. Run the [recovery](../tests/progress.recovery.test.ts) and [ownership audit](../tests/progress.audit.ts) fixtures through the local integration suite.

## Wire message

1. Choose the audience and direction. For a command on the existing action channel, extend [actionSchema](../packages/sim/schemas.ts) with a strict object including `requestId`. The [contract](../packages/contracts/index.ts) derives `Intent` without that ID. The [client's send function](../apps/client/net.ts) supplies it.
2. Add a case to [the action dispatcher](../packages/sim/actions.ts) and extend the handler's `Command` union if sharing a handler. `submitAction` caches the outcome of each parsed command by request ID for that member. Test replay of both success and failure. For a separate inbound channel add a [message budget](../apps/server/security.ts) and use the [relay’s](../apps/server/relay.ts) `receive` wrapper to retain seat checks.
3. Bound and parse incoming values before mutation. Resolve identity from the socket. Check the phase, authorization and [privacy rules](Security.md). Put personal data in private state or a targeted reply. Update [network listeners](../apps/client/net.ts) and [control validators](../apps/client/validate.ts) for new responses.
4. For a replicated field check [patch application](../packages/contracts/patch.ts) and [replication rules](Replication.md). An omitted key, a deleted key and an explicit `undefined` encoded as `null` in a binary frame have different implications. Give any behavior tied to a player-facing label a stable identifier. See the [cue catalog](../packages/content/cues.ts) and [protocol 7 examples](Replication.md#protocol-7-and-display-labels). Bump `protocol` for incompatible changes.

**Verify** malformed input, duplicate requests, stale sockets, reconnect, a missing baseline and another viewer’s privacy. Use [security](../tests/security.test.ts), [delta round trips](../tests/patch.test.ts) and [room tests](../tests/server.rooms.test.ts), then `npm run test:integration`. For additive fields, prove old traces still match after removing only the new fields from a comparison copy.
