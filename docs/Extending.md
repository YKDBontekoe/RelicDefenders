# Extending Relic Defenders

Start with the [contributor guide](../CONTRIBUTING.md) and a focused regression. The recipes below describe the current implementation. Several catalog positions have meaning outside their defining array.

[Defense](#defense) · [Weapon](#weapon) · [Enemy](#enemy) · [Ability](#ability) · [Mode](#mode) · [Region](#region) · [Forge operation](#forge-operation) · [Save field](#save-field) · [Wire message](#wire-message)

## Check compatibility first

**Hold new weapons, abilities and ordinary gear effects until existing IDs are pinned independently of catalog growth.** In [skills.ts](../packages/progression/skills.ts), `addBranch` takes the current tree length as its starting ID. One more weapon shifts class, ability and defense skills by ten. One more ability shifts defense skills by twelve. In the [gear catalog](../packages/progression/catalog.ts), the first twelve effects precede the boss signatures. Inserting an ordinary effect there reassigns existing boss effects. See [stable IDs](decisions/stable-ids.md).

1. Compare [catalog identities](../tests/golden.ids.json) with the parent revision. Preserve saved keys, branches, parents and exclusions. Exercise an existing hero and saved loadout through equip, restore and refund. Appending a catalog entry can still change a derived ID.
2. Follow the [content catalog](../packages/content/index.ts) through `validateContent` and [validateProgression](../packages/progression/verify.ts). Check fixed counts, schema bounds, the skill web for every class and defaults for shorter saved arrays. Preserve checks for broken references.
3. For simulation changes compare the first differing tick in the [golden traces](Golden.md). Preserve random draw order, arithmetic order and the [tick sequence](Simulation.md) during a refactor. Explain any intentional baseline changes in review.

Run a focused file from the root with a command such as `node --import tsx --test tests/sim.combat.test.ts`. For source changes run `npm run check` and `npm run build`. Document new exports with JSDoc covering units, invariants and failures where applicable. Follow [Code quality](CodeQuality.md) for integration and Chrome prerequisites. Rebuild and restart both peers together when the [shared revision](../scripts/revision.ts) changes.

## Defense

1. Define the defense in the content catalog. Set mana cost, shared DU, attack interval in ticks, range and footprint radius in metres, arc in degrees, attachment surface and blocking behavior. [Arena](../packages/sim/arena.ts) converts the equipped arc to radians and applies guidance and range bonuses.
2. Trace the blueprint through `createWeb` and `unlocked` in [skills.ts](../packages/progression/skills.ts). Defense branches currently come last, but ID 24 fails the unlock range check. Preserve the four native slots and add a reachable unlock. Extend proficiency arrays on existing profiles.
3. Pair [placement checks](../packages/sim/build.ts) with [construction, upgrades and targeting](../packages/sim/defenses.ts). Check support, air, hidden and line-of-sight rules. Select the specialization at tier three and the evolution at tier five. Keep [preview ranges](../apps/client/play/defensePlacement.ts) and [model motion](../apps/client/render/defense-motion.ts) aligned with the placed tower. A move after a hero swap must retain the original builder’s stats.

**Verify** both branches and every evolution in [controlled combat](../tests/golden.combat.ts). Check an occupied footprint, insufficient DU, a second player attempting a sale and relocation at max tier. Inspect the firing wedge on the map and in 3D. Run [pose tests](../tests/art-fortifications.test.ts) and [render budget tests](../tests/sim.render.test.ts).

## Weapon

1. Before expanding the catalog, resolve the skill ID issue above and check [impact packing](../packages/content/impact.ts). The next weapon ID, 15, currently denotes defense damage in the packed source field. Reserve a distinct encoding and test every existing source through the decoder. Follow the [wire recipe](#wire-message) for a format change.
2. Trace the weapon through class affinity, [loot selection](../packages/progression/loot.ts), proficiency, the skill web and [purchase validation](../packages/db/validation.ts). The purchase parser currently caps IDs at 14. Reload and fire intervals use ticks. Range below six metres selects melee behavior. Zero ammo means no magazine.
3. Match both triggers in [server firing](../packages/sim/weapons.ts) and [local trigger prediction](../apps/client/play/trigger.ts). Record `lastShot` on discharge. Drawing, guarding and remote detonation have separate feedback. Update the [weapon model and muzzle](../apps/client/render/weapons.ts) and check [audio cues](Audio.md).

**Verify** charge and release, empty magazines, switching, reload interruption, cover and reconnect. Compare predicted and confirmed timing in [trigger tests](../tests/client.weaponsound.test.ts), check [hit feedback](../tests/client.feedback.test.ts), inspect [weapon poses](../tests/art-weapon-motion.test.ts) and run `npm run test:motion`.

## Enemy

1. Reserve an unambiguous kind before editing the enemy table or a regional roster. Kind 20 already means the training dummy in [spawn.ts](../packages/sim/spawn.ts) and the [training command](../packages/sim/types.ts). Packed hit families from 21 identify bosses. Resolve both ranges together.
2. Set body dimensions in metres and speed in metres per second. Trace [wave selection](../packages/sim/waves.ts), spawn height, lane recovery and [AI](../packages/sim/ai.ts). Pair each `tell` with its resolution. For example, widening Slam requires checking the warning radius and the damaging area. Keep the warning attached so [interrupts](../packages/sim/damage.ts) can retire it.
3. Check discovery and kill credit, the [bestiary model](../apps/client/render/bestiary.ts) and the [aim point](../apps/client/play/targeting.ts).

**Verify** targets just inside and outside attack reach, a kill during windup, blocked routes and a complete wave. Use [encounters](../tests/sim.encounters.test.ts), [combat](../tests/sim.combat.test.ts) and [lane traversal](../tests/lanes.test.ts).

## Ability

1. Resolve the saved skill issue and the numeric split between ordinary skills 0–23 and Ultimates 24–29. An appended ordinary ability would become ID 30. The skill tree treats it as an Ultimate, [tool validation](../packages/db/validation.ts) rejects it and [deck normalization](../packages/sim/party.ts) rejects it in an ordinary slot. Check the [starter deck](../packages/progression/profile.ts) and all cross-class unlocks.
2. Implement the effect in [cast](../packages/sim/abilities.ts). Slots 0–3 use resources, 4 uses Ultimate charge and 5 commands the pet. The catalog gives cooldowns in seconds. Convert to ticks once. Preserve owner, origin and shared hit budget for delayed attacks.
3. Carry the original Ultimate ID through delayed visual phases. The [actor pose](../apps/client/render/actors.ts) and [Ultimate colors](../apps/client/render/ultimates.ts) use offsets from 24. The [effect dispatcher](../apps/client/render/effects.ts) only recognizes IDs 24–29. Check switch and interruption behavior with the original caster off the field.

**Verify** insufficient resources, cooldown boundaries, repeated requests and delayed hits. [Golden spell fixtures](../tests/golden.combat.ts) start from class defaults. Add an explicit equipped case for a learned ability and keep the [coverage assertion](../tests/golden.test.ts) exhaustive. Check [skill paths](../tests/skillPaths.test.ts) for every class.

## Mode

1. Add the choice to the catalog and [world screen](../apps/client/ui/world.tsx). Check the upper bound in `configSchema`, map compatibility, [roomLimit](../packages/contracts/index.ts) and minimum party size at readiness. Trace [Campaign access](../packages/progression/campaign.ts) through admission, join, proposal and travel.
2. Follow the chosen mode into Arena, [waves](../packages/sim/waves.ts), spawn pressure, DU, objectives, route changes and [reward risk](../packages/sim/rewards.ts). A Daily keeps mode 5 for records even when it plays another activity. Preserve that distinction when choosing which rules apply.
3. Check the summary, best-time keys, victory credit and [player handbook](Players.md#choosing-a-mission).

**Verify** minimum and maximum rosters, a late join, disconnected readiness, defeat and final reward delivery. Use [full runs](../tests/sim.runs.test.ts), [Campaign access](../tests/campaign.test.ts) and [room tests](../tests/server.rooms.test.ts). An opening trace alone cannot verify the final wave.

## Region

1. Check IDs before extending the outdoor map list. Map 10 already selects Headquarters in [layout](../packages/content/layout.ts), configuration checks and [reward application](../packages/progression/profile.ts). Indoor sites reuse parent region IDs. Preserve historical best times and separate indoor records.
2. Trace the regional roster, boss, loot materials, signature, pity counters and discoveries. Review fixed map bounds in the database parser and the Daily and featured rotations. Update [boss phases and counters](../packages/sim/encounters.ts) together.
3. Follow an existing [mission](../packages/content/missions.ts) or [stronghold](../packages/content/strongholds.ts) through the shared layout. Align gates, lanes, Heartstones, switches, solids, return paths and [Scout](../apps/client/render/scout.ts). Check signed slopes in both horizontal axes and all switch combinations.

**Verify** ground routes to every assigned objective and hero crossings both ways. Exercise [paths](../tests/paths.test.ts), [outer approaches](../tests/outskirts.test.ts) and [elevation](../tests/elevation.test.ts). Inspect the [environment views](Environment.md) and complete the chapter from a disposable profile. Use `npm run test:campaign` to recheck the first unlock and reload.

## Forge operation

1. Add the operation to `CraftOperation` and any inputs to `CraftAction` in [progression types](../packages/progression/types.ts). Extend the strict [action parser](../packages/db/validation.ts) and append a [recipe](../packages/progression/collection.ts) so existing discovery keys remain stable.
2. Put eligibility, materials, discounts and the displayed result in [previewCraft](../packages/progression/loot.ts). Keep the preview pure. In `craft`, recompute the quote, charge once and apply the result using the supplied random stream. Check escrow, locks, sockets and saved loadouts before destroying an item.
3. Wire [ForgeAction](../apps/client/ui/builds.tsx) through [store.act](../apps/client/store.ts). Keep the station check in [rooms.ts](../apps/server/rooms.ts). Brann’s active conversation authorizes crafting at facility 1. Salvage is the existing portable exception.

**Verify** an unaffordable quote, changed inventory, duplicate request ID and loss of access after dismissal or disconnect. Cover [progression](../tests/progress.test.ts), [database transactions](../tests/progress.postgres.test.ts) and [resident services](../tests/server.services.ts) with `npm run test:integration`. Use `npm run test:collection` to exercise the forge in Chrome.

## Save field

1. Decide whether the value belongs to the player, one realm, an owned instance or an individual run. Trace the [schema](../packages/db/schema.ts) and [persistence guide](Persistence.md). For a realm field add its type, fresh default and behavior during [season rollover](../packages/db/season.ts).
2. Update [snapshot, readProfile and writeProfiles](../packages/db/storage.ts) together. Supply a compatible default for old rows and preserve valid zero values. For example, a shorter proficiency array needs its new entries initialized or `applyReward` skips them. Normalized instance writes can skip unchanged rows, so plan an explicit backfill when needed.
3. Add any SQL changes as a new [migration and journal entry](../packages/db/migrations). Leave applied scripts intact. A profile revision orders updates. It cannot tell you which historical JSON shape was written.

**Verify** a pre-change save, fresh profile, second read after mutation, failed transaction, guest upgrade, seasonal transfer and replay of an old pending grant. Run the [recovery](../tests/progress.recovery.test.ts) and [ownership audit](../tests/progress.audit.ts) fixtures through the local integration suite.

## Wire message

1. Choose the audience and direction. For a command on the existing action channel, extend [actionSchema](../packages/sim/types.ts) and handle it in [Mission](../packages/sim/index.ts). The [contract](../packages/contracts/index.ts) derives `Intent` without the request ID. For a separate inbound channel add a [message budget](../apps/server/security.ts) and use the room’s `receive` wrapper to retain seat checks.
2. Bound and parse incoming values before mutation. Resolve identity from the socket. Check the phase, authorization and [privacy rules](Security.md). Put personal data in private state or a targeted reply. Update [network listeners](../apps/client/net.ts) and [control validators](../apps/client/validate.ts) for new responses.
3. For a replicated field check [patch application](../packages/contracts/patch.ts) and [replication rules](Replication.md). An omitted key, a deleted key and an explicit `undefined` encoded as `null` in a binary frame have different implications. Bump `protocol` for incompatible changes.

**Verify** malformed input, duplicate requests, stale sockets, reconnect, a missing baseline and another viewer’s privacy. Use [security](../tests/security.test.ts), [delta round trips](../tests/patch.test.ts) and [room tests](../tests/server.rooms.test.ts), then `npm run test:integration`. For additive fields, prove old traces still match after removing only the new fields from a comparison copy.
