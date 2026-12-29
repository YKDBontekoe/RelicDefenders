# Extending Relic Defenders

Start with the [contributor guide](../CONTRIBUTING.md) and a focused regression. The recipes below describe the current implementation. Several catalog positions have meaning outside their defining array.

[Defense](#defense) · [Weapon](#weapon) · [Enemy](#enemy) · [Ability](#ability) · [Mode](#mode) · [Region](#region) · [Forge operation](#forge-operation) · [Save field](#save-field) · [Wire message](#wire-message)

## Check compatibility first

**Keep every published ID attached to its original meaning.** Add a named constant in [ids.ts](../packages/content/ids.ts) and append the corresponding catalog entry. Use that constant for dispatch, comparisons and membership tests. The [content entry point](../packages/content/index.ts) re-exports the catalogs. Room, slot and appearance IDs live in the [progression catalog](../packages/progression/catalog.ts). See [stable IDs](decisions/stable-ids.md) for the compatibility rationale.

**Pin each new skill branch before release.** Append its first free skill ID to the matching array in `branchStarts` in [skills.ts](../packages/progression/skills.ts). For a shared discipline, assign its root ID in `sharedRoots` and give that ID a summary in [skillPaths.ts](../apps/client/ui/skillPaths.ts). Compute the first free ID from the end of the **entire** released tree. For example, with 1,258 published nodes, a new defense could take 1258–1269, a weapon 1270–1279 and an ability 1280–1291. The order can differ from the order in which the factories run. Keep each range contiguous. Unpinned draft branches share the tail and can move relative to one another.

**Append gear effects after the last effect**, including any signatures. A boss template stores its exact `signature` ID in [uniques](../packages/progression/catalog.ts). Leave a new ordinary effect out of those references. Verify that ordinary loot can roll the effect, that the forge can extract and imprint it, and that boss signatures remain locked.

1. Compare [catalog identities](../tests/golden.ids.json) with the parent revision. Preserve saved keys, branches, parents and exclusions. Exercise an existing hero and saved loadout through equip, restore and refund.
2. Run `validateContent` and [validateProgression](../packages/progression/verify.ts). Check schema bounds, the skill web for every class and defaults for shorter saved arrays. Keep reserved IDs and packed fields disjoint.
3. For simulation changes compare the first differing tick in the [golden traces](Golden.md). Preserve random draw order, arithmetic order and the [tick sequence](Simulation.md) during a refactor. Explain any intentional baseline changes in review.

Run a focused file from the root with a command such as `node --import tsx --test tests/sim.combat.test.ts`. For source changes run `npm run check` and `npm run build`. Document new exports with JSDoc covering units, invariants and failures where applicable. Follow [Code quality](CodeQuality.md) for integration and Chrome prerequisites. Rebuild and restart both peers together when the [shared revision](../scripts/revision.ts) changes.

## Defense

1. Append a named record in [defenses.ts](../packages/content/defenses.ts). Set `classId`, mana cost, shared DU, attack interval in ticks, range and footprint radius in metres, arc in degrees, attachment surface and blocking behavior. Add a matching `chassisHeight` in [props.ts](../packages/content/props.ts) and check that the resulting collision box has a finite height.
2. Pin the 12-node blueprint branch. Check `createWeb` and `unlocked` in [skills.ts](../packages/progression/skills.ts). The first four native defenses seed a hero's slots. Reach the new branch from another class and equip it. Check proficiency on both a [fresh profile](../packages/progression/profile.ts) and an [older save](../packages/db/storage.ts).
3. Set the targeting traits and register the handler in `activations`. Pair [placement checks](../packages/sim/build.ts) with [construction, upgrades and targeting](../packages/sim/defenses.ts). Check support, air, hidden and line-of-sight rules. Select the specialization at tier three and the evolution at tier five. Keep [preview ranges](../apps/client/play/defensePlacement.ts) and [model motion](../apps/client/render/defenses/defense-motion.ts) aligned with the placed tower. A move after a hero swap must retain the original builder’s stats.

**Verify** both branches and every evolution in [controlled combat](../tests/golden.combat.ts). Check an occupied footprint, insufficient DU, a second player attempting a sale and relocation at max tier. Inspect the firing wedge on the map and in 3D. Run [pose tests](../tests/art-fortifications.test.ts) and [render budget tests](../tests/sim.render.test.ts).

## Weapon

1. Append a [weapon](../packages/content/weapons.ts) and pin its ten skill nodes. Check [impact packing](../packages/content/impact.ts). The five-bit field keeps codes 15–18 for defense, spell, pet and environment. Weapon IDs 15–27 use codes 19–31. Test round trips for each source and use the [wire recipe](#wire-message) before exceeding this capacity.
2. Trace the weapon through [class affinity](../packages/content/classes.ts), [loot selection](../packages/progression/loot.ts), proficiency, the skill web and [purchase and order validation](../packages/db/validation.ts). Reload and fire intervals use ticks. Range below six metres selects melee behavior. Zero ammo means no magazine.
3. Set shared timing in [the weapon catalog](../packages/content/weapons.ts) and register the projectile handler or explicit melee entry in `projectilesByWeapon`. Match both triggers in [server firing](../packages/sim/weapons.ts) and [local trigger prediction](../apps/client/play/trigger.ts). Record `lastShot` on discharge. Drawing, guarding and remote detonation have separate feedback. Update the [weapon model and muzzle](../apps/client/render/actors/weapons.ts) and check [audio cues](Audio.md).

**Verify** charge and release, empty magazines, switching, reload interruption, cover and reconnect. Compare predicted and confirmed timing in [trigger tests](../tests/client.weaponsound.test.ts), check [hit feedback](../tests/client.feedback.test.ts), inspect [weapon poses](../tests/art-weapon-motion.test.ts) and run `npm run test:motion`.

## Enemy

1. Resolve the reserved ID boundary first. `EnemyId.TrainingDummy` owns kind 20 in [spawn.ts](../packages/sim/spawn.ts) and the [training command](../packages/sim/schemas.ts). [Packed hit families](../packages/content/impact.ts) from 21 identify bosses. Assign an unused ID, reserve a distinct encoding and update [catalog validation](../packages/content/index.ts). Prove existing hits still decode correctly. Only then add the entry to [enemies.ts](../packages/content/enemies.ts) and a [regional roster](../packages/content/maps.ts).
2. Register a `tactics` handler and set interruptibility and armor in the catalog. Set body dimensions in metres and speed in metres per second. Trace [wave selection](../packages/sim/waves.ts), spawn height, lane recovery and [AI](../packages/sim/ai.ts). Pair each `tell` with its resolution. Register a new windup key in [strikeNames](../packages/content/cues.ts), implement its `impacts` entry and key the warning shape to `cueKind`. For example, widening Slam requires checking the warning radius and the damaging area. Keep the warning attached so [interrupts](../packages/sim/damage.ts) can retire it.
3. Confirm that the wave forecast at the new ID is a finite count and that the training command can select both the newcomer and the dummy. Check discovery and kill credit, the [bestiary model](../apps/client/render/bestiary/bestiary.ts) and the [aim point](../apps/client/play/targeting.ts).

**Verify** targets just inside and outside attack reach, a kill during windup, blocked routes and a complete wave. Use [encounters](../tests/sim.encounters.test.ts), [combat](../tests/sim.combat.test.ts) and [lane traversal](../tests/lanes.test.ts).

## Ability

1. Append a record in [abilities.ts](../packages/content/abilities.ts) with `classId`, `ultimate` and an `icon` cell in the [ability atlas](../apps/client/ui/common.tsx). Check the sheet dimensions before allocating that cell. Pin the 12-node branch. The first four ordinary abilities and first Ultimate per class supply the [starter deck](../packages/progression/profile.ts). Test cross-class learning, [tool validation](../packages/db/validation.ts) and [deck normalization](../packages/sim/party.ts) for both slot types.
2. Register the effect in the [casts table](../packages/sim/abilities.ts). Slots 0–3 use resources, 4 uses Ultimate charge and 5 commands the pet. The catalog gives cooldowns in seconds. Convert to ticks once. Preserve owner, origin and shared hit budget for delayed attacks.
3. Carry the original Ultimate ID through delayed visual phases. The [actor pose](../apps/client/render/actors/actors.ts) and [Ultimate colors](../apps/client/render/core/ultimates.ts) use the ability’s class. The [effect dispatcher](../apps/client/render/core/effects.ts) reads the Ultimate flag. Check switching and interruption with the original caster off the field.

**Verify** insufficient resources, cooldown boundaries, repeated requests and delayed hits. [Golden spell fixtures](../tests/golden.combat.ts) start from class defaults. Add an explicit equipped case for a learned ability and keep the [coverage assertion](../tests/golden.test.ts) exhaustive. Check [skill paths](../tests/skillPaths.test.ts) for every class.

## Mode

1. Add the new ID to `ModeId`. Append an activity with explicit pacing, room size, wave and reward rules in [modes.ts](../packages/content/modes.ts) and add it to the [world screen](../apps/client/ui/world/activities.tsx). Check [configuration parsing](../packages/sim/schemas.ts), map compatibility, `roomLimit` and minimum party size at readiness. Trace [Campaign access](../packages/progression/campaign.ts) through admission, join, proposal and travel.
2. Follow the chosen mode into [Arena](../packages/sim/arena.ts), [waves](../packages/sim/waves.ts), spawn pressure, DU, objectives, route changes and [reward risk](../packages/sim/rewards.ts). A Daily keeps `ModeId.DailyChallenge` in its configuration even when it plays another activity. Preserve that distinction when choosing which rules apply.
3. Check the summary, best-time keys, victory credit and [player handbook](Players.md#choosing-a-mission).

**Verify** minimum and maximum rosters, a late join, disconnected readiness, defeat and final reward delivery. Use [full runs](../tests/sim.runs.ts), [Campaign access](../tests/campaign.test.ts) and [room tests](../tests/server.rooms.test.ts). An opening trace alone cannot verify the final wave.

## Region

1. Reserve an outdoor ID before expanding [maps.ts](../packages/content/maps.ts). `RegionId.Headquarters` owns map 10 in [layout](../packages/content/layout.ts), [configuration checks](../packages/sim/schemas.ts) and [reward application](../packages/progression/profile.ts). Update the reserved range and compatibility tests together, including old Headquarters selections. Indoor sites reuse parent region IDs. Preserve historical best times and separate indoor records.
2. Register `regionalHazards` and the boss handler in [encounters](../packages/sim/encounters.ts). Trace the regional roster, boss, loot materials, explicit signature, pity counters and discoveries. Review [database bounds](../packages/db/validation.ts), [Daily and featured rotations](../packages/content/index.ts) and [boss phases and counters](../packages/sim/encounters.ts). Map count changes can alter the destination for a fixed seed.
3. Register the playable radius in the shared layout’s `innerBounds`. [Enemy march speed](../packages/sim/ai.ts) uses this radius even on a reused layout. Follow an existing [mission](../packages/content/missions.ts) or [stronghold](../packages/content/strongholds.ts) through the shared layout. Align gates, lanes, Heartstones, switches, solids, return paths and [Scout](../apps/client/render/world/scout.ts). Check signed slopes in both horizontal axes and all switch combinations.

**Verify** ground routes to every assigned objective and hero crossings both ways. Exercise [paths](../tests/paths.test.ts), [outer approaches](../tests/outskirts.test.ts) and [elevation](../tests/elevation.test.ts). Inspect the [environment views](Environment.md) and complete the chapter from a disposable profile. Use `npm run test:campaign` to recheck the first unlock and reload.

## Forge operation

1. Add the operation to `CraftOperation` and any inputs to `CraftAction` in [progression types](../packages/progression/types.ts). Extend the strict [action parser](../packages/db/validation.ts) and append a [recipe](../packages/progression/collection.ts) so existing discovery keys remain stable.
2. Put eligibility, materials, discounts and the displayed result in [previewCraft](../packages/progression/loot.ts). Keep the preview pure. In `craft`, recompute the quote, charge once and apply the result using the supplied random stream. Check escrow, locks, sockets and saved loadouts before destroying an item.
3. Wire [ForgeAction](../apps/client/ui/builds/forge.tsx) through [store.act](../apps/client/store.ts). Declare the station and owner alongside the schema. Enforce access through [stations.ts](../apps/server/stations.ts). Brann’s active conversation authorizes crafting at [FacilityId.Blacksmith](../packages/content/facilities.ts). Salvage is the existing portable exception.

**Verify** an unaffordable quote, changed inventory, duplicate request ID and loss of access after dismissal or disconnect. Cover [progression](../tests/progress.test.ts), [database transactions](../tests/progress.postgres.test.ts) and [resident services](../tests/server.services.ts) with `npm run test:integration`. Use `npm run test:collection` to exercise the forge in Chrome.

## Save field

1. Decide whether the value belongs to the player, one realm, an owned instance or an individual run. Trace the [schema](../packages/db/schema.ts) and [persistence guide](Persistence.md). For a realm field add its type, fresh default and behavior during [season rollover](../packages/db/season.ts).
2. Update [snapshot, readProfile and writeProfiles](../packages/db/storage.ts) together. Supply a compatible default for old rows and preserve valid zero values. Catalog-indexed counters are padded with zeros after checking the stored balances. For a format change append one pure step to [upgrades.ts](../packages/db/upgrades.ts). A missing version means 1. The upgrade path rewrites every instance before committing the new format, including rows that normal writes skip. Test rollback and refusal of a newer format.
3. Add any SQL changes as a new [migration and journal entry](../packages/db/migrations). Leave applied scripts intact. A profile revision orders updates. It cannot tell you which historical JSON shape was written.

**Verify** a pre-change save, fresh profile, second read after mutation, failed transaction, guest upgrade, seasonal transfer and replay of an old pending grant. Run the [recovery](../tests/progress.recovery.test.ts) and [ownership audit](../tests/progress.audit.ts) fixtures through the local integration suite.

## Wire message

1. Choose the audience and direction. For a command on the existing action channel, extend [actionSchema](../packages/sim/schemas.ts) and handle it in [the action dispatcher](../packages/sim/actions.ts). The [contract](../packages/contracts/index.ts) derives `Intent` without the request ID. For a separate inbound channel add a [message budget](../apps/server/security.ts) and use the [relay’s](../apps/server/relay.ts) `receive` wrapper to retain seat checks.
2. Bound and parse incoming values before mutation. Resolve identity from the socket. Check the phase, authorization and [privacy rules](Security.md). Put personal data in private state or a targeted reply. Update [network listeners](../apps/client/net.ts) and [control validators](../apps/client/validate.ts) for new responses.
3. For a replicated field check [patch application](../packages/contracts/patch.ts) and [replication rules](Replication.md). An omitted key, a deleted key and an explicit `undefined` encoded as `null` in a binary frame have different implications. Give any behavior tied to a player-facing label a stable identifier. See the [cue catalog](../packages/content/cues.ts). Bump `protocol` for incompatible changes.

**Verify** malformed input, duplicate requests, stale sockets, reconnect, a missing baseline and another viewer’s privacy. Use [security](../tests/security.test.ts), [delta round trips](../tests/patch.test.ts) and [room tests](../tests/server.rooms.test.ts), then `npm run test:integration`. For additive fields, prove old traces still match after removing only the new fields from a comparison copy.
