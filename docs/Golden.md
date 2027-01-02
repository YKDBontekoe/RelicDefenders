# Golden tests

Run `node --import tsx --test tests/golden.test.ts` from the repository root with Node.js 24. No services or GPU are needed. To investigate a single case, use `node --import tsx --test --test-name-pattern='golden defense 12$' tests/golden.test.ts`.

## What is pinned

- [Catalog identities](../tests/golden.ids.json) record numeric IDs by array position, including all 1,258 skill nodes and 22 gear effects at the initial baseline. Each skill also carries its explicit ID, tree, subject, weapon, branch and name. Discoveries use their saved string keys. Extend lists at the end. Review any display-name change against the same saved identity.
- [Mission traces](../tests/golden.test.ts) fix the run ID, seed and day. They capture the opening and every tick for 120 steps in all nine modes, ten Campaign regions and four Indoor siege sites. They include every player's private state, drained rewards and the result of leaving. The Raid starts with four players. A separate complete Indoor siege victory records every snapshot and private view sampled by the [driver](../tests/sim.fixture.ts) every four steps, plus all rewards and the final pocket.
- [Controlled combat](../tests/golden.combat.ts) exercises 24 defenses across both branches and four evolutions each, 30 active and Ultimate abilities, 15 companion commands, both triggers on 15 weapons, 20 enemies and 10 bosses. These fixtures isolate activation and a bounded period of follow-through. The full mission tests remain responsible for complete paths, wave transitions and final balance.
- [Progression fixtures](../tests/progress.fixture.ts) use fixed UUIDs, time and randomness. For each class the test records profile and combat build after creation, skills, a saved loadout, a crafted rune, a room upgrade, a second hero and three reward types. Two more cases cover trade reservation, refund and settlement with gold, a rune and materials.

## Protocol 7 compatibility

For scenarios with unchanged gameplay the test checks two SHA-256 digests. The [protocol 6 baseline](../tests/golden.hashes.json) receives the same frames with only the six [new wire keys](Replication.md#protocol-7-and-display-labels) omitted. The [protocol 7 baseline](../tests/golden.protocol-7.hashes.json) receives the entire frame. Both sets must cover the same scenarios. This preserves the original compatibility proof while also detecting changes to the new fields.

Before recording protocol 7 we ran the projection against all 120 previous digests and checked the unchanged catalog snapshot. The recording run repeated that check before writing the new list. Review any future protocol expansion separately. A temporary projection must never hide changes to an existing field.

## Protocol 8 waves and merchant IDs

The [protocol 8 wave baseline](../tests/golden.protocol-8.hashes.json) pins the full wire frames for the eight combat mode openings, nine additional Campaign openings, three additional Indoor siege openings and one complete Indoor siege. The test requires exactly that set. Headquarters, controlled combat, progression and trade still check both original digests.

At `6fe5748` all 120 previous traces reproduced both baselines. With denser waves, 99 still matched both. For the other 21 the first differing frame changed only the initial count and per-kind forecast. For example, Normal Campaign changed from 49 enemies to 123. The full Indoor siege victory now samples 1,915 frames instead of 1,825, including the new opportunity to collect drops before leaving. The catalog adds the Veiled Alcove and Vesper at the end of their respective lists. It also pins the merchant categories, price bands, outcomes and curses used by saved equipment.

## Protocol 9 loot and stream split

The [protocol 9 differences](../tests/golden.protocol-9.hashes.json) cover twelve scenarios compared against main at `30d8f96`. The two Indoor siege fixtures first differ at sample 35 (an extra private drop) and sample 3 (fractional mission gold). Separating spawn and combat draws changes projectile spread in spells 2 at sample 212 and weapon 1's first hit from 240 to 268. The [stream regression](../tests/sim.streams.test.ts) checks every public tick of a full mission at three different equipment volumes.

The six creation fixtures now include a zero Crown Shard balance and the first eight personal stock items. Allocating those item IDs changes later deterministic UUIDs in the two trade fixtures. All other traces still check the earlier baselines. The final seal outcome keeps its numeric ID and uses the name Exalted. The currency list appends Crown Shards. [Legacy loot previews](../tests/progress.economy.test.ts) separately check 512 rolls against the older build.

## Softer movement

Heroes now [carry speed](Simulation.md#movement-handling) out of stops, slides and dodges. Compared with `67e19ae`, only the complete Indoor siege changed. Its first difference is sample 608, where the hero released the stick and coasted instead of stopping. The aim and hit positions follow from that. The scripted siege still ends in victory. Both of its digests in the [effects list](../tests/golden.effects.hashes.json) were recorded again. Every other trace is unchanged.

## Quicker falls and downhill slides

Heroes now [fall faster than they rise](Simulation.md#movement-handling) and slides follow slopes. Compared with `1a80abc`, five Campaign openings (1, 2, 3, 4 and 6), Indoor siege opening 1 and the complete Indoor siege changed. In each one the first difference is the height and vertical speed of a hero walking off a ledge. Their digests in the protocol 8 and [effects](../tests/golden.effects.hashes.json) lists were recorded again. Every other trace is unchanged.

## Defense shots in flight

Siege cannon, Ballista, Bolt turret and Mortar shots now [take time to arrive](Simulation.md#defense-shots). Compared with `8241961`, defenses 2, 8, 10 and 12 and the complete Indoor siege changed. Their damage lands later and the cannon adds a projectile. The scripted siege still ends in victory. The [effects list](../tests/golden.effects.hashes.json) records new digests for these five. Every other trace is unchanged.

## Defense cores

A mission can now drop a [defense core](Simulation.md#defense-cores). Compared with `b040378`, only the complete Indoor siege changed, because its hero finds one. The private view gains `core` and the final reward gains `cores`. Leaving those two fields out of the comparison reproduced both earlier digests, so no public state, draw or damage value moved. The [effects list](../tests/golden.effects.hashes.json) records new digests for this scenario.

## Bigger waves

Every rank now sends [more troops](Balance.md#bigger-waves) in larger packs. The same 21 mission, Campaign and Indoor siege traces as in the first denser waves changed, because their forecasts and counts differ. No combat, class, enemy or progression trace moved. The protocol 8, protocol 9 and effects lists record new digests for those 21.

## Harder Normal to Inferno

Troops have [more health and damage](Balance.md#harder-normal-to-inferno) on the first four ranks. The same 21 mission, Campaign and Indoor siege traces changed, because every one of them starts on Normal with troops on the field. Forecasts, counts and pack sizes on Normal are unchanged. No combat, class, enemy or progression trace moved. The protocol 8, protocol 9 and effects lists record new digests for those 21.

## Protocol 10 Expedition journey

Expeditions now send a [journey](Replication.md#protocol-10-expedition-journey) in place of two route fields that every mode carried empty. The test puts those empty fields back before hashing. With that projection every earlier digest still matches except the Expedition opening, whose digest is recorded anew. No other mode changed a frame.

## Spread out loot

Several items from one enemy now [land apart](Simulation.md#loot-on-the-ground) instead of on one point. Compared with `44aa093`, only the complete Indoor siege changed. Every public snapshot and every reward is identical. Leaving out drop positions and the pickup prompt, which depends on them, reproduced every private view too. The [effects list](../tests/golden.effects.hashes.json) records new digests for this scenario.

## Inspecting a difference

The [digest list](../tests/golden.hashes.json) starts at revision `445bb96`. Each scenario streams JSON arrays followed by a newline into SHA-256. Serialize in the original order, before the next step can mutate a view. Changing field order can change a digest even if the numeric values are equal.

Compare the first differing frame against the parent revision. Check the inputs, random draw order, arithmetic order and timing. For new wire fields, remove only the explicitly added fields from the comparison copy and prove the previous digests still match before recording the new ones. Never refresh the list solely to silence a mismatch. Review fixture and baseline changes together.

These hashes cover the pure rules. They do not prove transaction isolation, delivery to clients, controller behavior or rendering. Run `npm run test:integration` for database and network changes, and use the [quality guide](CodeQuality.md) for browser checks.

## Where the tests reach

At protocol 7 revision `a87ec10`, a scan of the 68 top-level TypeScript test files counted distinct modules named by a relative import, including type imports and literal dynamic imports. It counted each target once and stopped at re-exports. The denominator includes TypeScript source files in each directory and its subdirectories, excluding declarations. This measures direct references. It cannot establish line or branch coverage.

| Area        | Directly referenced modules | Total |
| ----------- | --------------------------: | ----: |
| Content     |                          11 |    27 |
| Simulation  |                          18 |    27 |
| Contracts   |                           2 |     2 |
| Progression |                           5 |    11 |
| Database    |                           5 |    17 |
| Server      |                          16 |    24 |
| Client      |                          91 |   248 |

The [control entry point](../apps/client/play/controls.ts), [HUD](../apps/client/ui/hud.tsx), [results](../apps/client/ui/results.tsx), [room client](../apps/client/net.ts), [settings](../apps/client/settings.ts) and [market](../packages/db/market.ts) have no direct imports from those files. Check the [input](../tests/client.controls.test.ts) and [screen helpers](../tests/client.screens.test.ts) in isolation, then exercise the assembled game with `npm run test:browser`. Use `npm run test:integration` to cover the real database and server paths.
