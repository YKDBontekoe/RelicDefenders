# Model review

This review covers the WebGPU models in the Codex, camp, missions and headquarters. It samples equipment combinations, tower evolutions and environments. See [Rendering](Rendering.md) for asset ownership, provenance, generation and browser setup.

## Changes prompted by the review

1. **Combat recognition.** The Grunt, Sapper and Saboteur shared a torso and ear profile that hid their equipment at lane distance. The Sapper now carries red charges and a lit fuse above its shoulders. A luminous coil and an open spanner identify the Saboteur. Compare the three from the front and back in the [bestiary](../apps/client/render/bestiary/bestiary.ts).
2. **Weapon selection.** The shotgun now has a short carved stock, flared twin barrels and a wide foregrip. Its grip positions and firing axis still match the mounted [weapon pose](../apps/client/render/actors/actors.ts).
3. **Armor rewards.** Thorn Regent adds forked branches and overlapping leaves. Millbreaker adds toothed wheels around blue hubs. Both follow each class's shoulder joints, leaving the Engineer's gun arm clear.

## What was inspected

| Family                                                                                                                                                       | Coverage and findings                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Companions](../apps/client/render/companions/companions.ts)                                                                                                 | All 15 species from the front, side and rear, including grown, rare and equipped examples. New [beasts](../apps/client/render/companions/companion-beasts.ts), [fliers](../apps/client/render/companions/companion-fliers.ts) and [constructs](../apps/client/render/companions/companion-constructs.ts) have distinct profiles and motion. The stag has a short brush, the beetle plants alternating tripods, and the moth's streamers clear the plinth. |
| [Heroes and armor](../apps/client/render/actors/costumes.ts)                                                                                                 | Six classes and 16 armor samples. The sword, quiver, goggles, staff and scythe identify the classes. Both new shoulder silhouettes were checked on every class. Other boss sets still rely more on color and trim.                                                                                                                                                                                                                                        |
| [Attendants](../apps/client/render/actors/uniforms.ts) and [townsfolk](../apps/client/render/world/townsfolk.ts)                                             | All 12 attendants, smith and merchant conversations, and a furnished plaza with moving residents. The four full robes now hide knees and boot cuffs throughout the idle sway.                                                                                                                                                                                                                                                                             |
| [Enemies and bosses](../apps/client/render/bestiary/bestiary.ts)                                                                                             | All 20 ordinary enemies and 10 bosses. The [Burrower](../apps/client/render/bestiary/bestiary-oddities.ts) now has a tapered shell, separated eyes and armored digging limbs. The Roc's wings and the Marshal's shield remain distinct. Watch for smaller raiders hidden behind the front rank.                                                                                                                                                           |
| [Defenses](../apps/client/render/defenses/fortifications.ts)                                                                                                 | All 24 kinds at tier one and one tier-five evolution apiece. Separate activation cycles cover both detail levels. Check the [mechanisms and mounting points](Rendering.md) in the Codex and ground traps when several units overlap.                                                                                                                                                                                                                      |
| [Weapons](../apps/client/render/actors/weapons.ts), [runes and furnishings](../apps/client/render/world/decorations.ts)                                      | All 15 weapon families, 11 rune symbols and 12 decoration types. Rune symbols distinguish the cyan variants. Paired daggers and the sword with shield display together.                                                                                                                                                                                                                                                                                   |
| [Atlas](../apps/client/render/core/atlas.ts), [crossings](../apps/client/render/world/crossings.ts) and [objectives](../apps/client/render/world/shrines.ts) | Ten landmark miniatures, the world view, camp, Emberfall bridges, stairs, portal, lever and Heartstone. Frostveil's snowy ridges now frame its beacon and lit entry. The miniature has no effect on navigation.                                                                                                                                                                                                                                           |

At the far level of detail, the Saboteur uses 2,100 triangles and the Sapper uses 1,972 against the [2,150 limit](../tests/sim.render.test.ts). The shotgun uses 690 triangles at low detail and 2,556 at full detail, down from 1,020 and 2,636.

### Battlefield geometry

Each mission uses its own [district buildings](../apps/client/render/world/districts.ts), [stone and ice profiles](../apps/client/render/world/ridges.ts) and [regional scenery](../apps/client/render/world/vistas.ts). Portal piers and lights are recessed behind the gate's gameplay plane, including their closest point at the low detail level. The [outer terrain guide](Environment.md) maps the 55 entrances to their regions, route lengths and controls. The [Scout model](../apps/client/render/world/scout.ts) draws from the same layout through a separate camera.

## Inspect the models in the game

In [the Codex](Players.md#watch-a-defense-in-action), pick a defense and drag its model to inspect the moving parts. Each of the 24 mechanisms has 14 selectable variants across its five tiers. The selector offers one each at tiers I and II, two branches each at III and IV, and eight combinations of specialization and evolution at V. [Model checks](../tests/art-fortifications.test.ts) cover all 336 selections. [Combat checks](../tests/sim.combat.test.ts) exercise all 192 final upgrade paths.

The two sheets below use the game's WebGPU renderer. The first shows all 15 grown companions with equipment. The second shows one tier-five build for each defense. Inspect the joints and projectiles in motion as well as the silhouettes.

![All fifteen grown companion species with equipment](images/companions.jpg)

![The twenty-four defenses arranged by hero class, one tier-five variant each](images/defenses.jpg)

## Repeat the checks

The [companion tests](../tests/art-companions.test.ts) build 1,800 combinations across species, growth, both mature forms, palettes, [accessories](../apps/client/render/companions/companion-kit.ts) and detail levels. They also sample posed vertices, blinks and reduced motion. The [other model tests](../tests/art-models.test.ts) cover the robe, beacon, Burrower, raider packs, shotgun grips and both shoulder treatments.

```sh
node --import tsx --test tests/art*.test.ts tests/sim.render.test.ts
node --import tsx tests/art/capture.ts fortificationssize1088x1632 fortifications-grown-size1088x1632 fortifications-time12-size1088x1632
node --import tsx tests/art/capture.ts zoo0 zoo0low zoo2gear zoo2back zoo2rare pet10grownside
node --import tsx tests/art/capture.ts enemy3still enemy14back weapon0side weapon1side armor2 armor3 bestiarysize1440x1152
node --import tsx tests/art/capture.ts world4still map4still enemy6still arena0back arena0bridgepet10 arena0stairspet3 arena10fullwalk
```

During the companion pass, with the same renderer and camera, the 15-pet gallery used 36 draws before and after the model changes. Reported geometry rose from 3.54 to 4.00 MB at normal detail and fell from 1.29 to 1.13 MB at low detail. Two paired runs of six fixtures on Chrome WebGPU (Apple Metal 3, 1280 × 720 viewport, 180 frames per fixture, local work based on `3ccd6d1`) reported 60 fps. Frame time at the 95th percentile ranged from 17.3 to 18.3 ms before and 17.7 to 18.3 ms after. The fixtures held the renderer fixed before the subsequent raider, shotgun and armor work. These are desktop samples. See [Rendering](Rendering.md) for broader benchmarks.

```sh
ART_METRICS_ONLY=1 ART_SIZE=1280x720 node --import tsx tests/art/capture.ts camp0petmeasure arena0pet2measure arena0stressbossmeasure arena0stressbossmeasurelow arena10fullmeasure arena10fullmeasurelow
```
