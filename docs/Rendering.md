# Rendering and model sources

Relic Defenders draws the title, camp, customization preview, atlas, missions, tactical view and headquarters on one Babylon Lite WebGPU surface. The title and camp share a rigged party, companions, a fire and six interactive landscapes. Interface artwork, music and voice cues have separate generation records in [illustrations.json](../assets/illustrations.json), [orchestra.json](../assets/orchestra.json), [places.json](../assets/places.json) and [voices.json](../assets/voices.json).

## Frame ownership

The [renderer](../apps/client/render/core/index.ts) owns the WebGPU surface. [Pipeline setup](../apps/client/render/core/pipeline.ts) allocates targets, compiles passes, creates the batch cache and binds lighting once per device. Frame submission updates uniforms and instance data. Keep multisampled color and depth together through the final geometry layer, then resolve once.

[Camera modes](../apps/client/render/core/camera.ts) select the title, menu, map or shoulder view. During a boss introduction the shoulder camera keeps following input behind the cut. In [mission drawing](../apps/client/render/core/mission.ts), the world precedes player poses, enemies and defenses. The [effect pass](../apps/client/render/core/effects.ts) consumes muzzle and socket transforms from that frame. Its projection scratch fields are reused synchronously. Do not retain them in delayed callbacks. The [label pass](../apps/client/play/labels.ts) reserves HUD space before it places targets and loot. [Nameplates](../apps/client/play/nameplates.ts) cache each label until its text, size or color changes. Draw values that move every frame, such as health, over the finished copy.

Group device and frame code in `core`, heroes in `actors`, hostile rigs in `bestiary`, pets in `companions`, tower models in `defenses` and scenery in `world`. The [existing size exceptions](../scripts/quality/budgets.json) include long, sequential geometry builders. Keep related geometry together when breaking it up would obscure the local coordinate system. New functions still use the standard limits.

## Authorship and licenses

The Relic Defenders project created the 3D assets with OpenAI Codex from the supplied design. The mesh curves, skeletons, poses, equipment, landscapes, materials, texture fields and effects are original TypeScript and WGSL sources under [apps/client/render](../apps/client/render). The 3D exports use no third-party meshes, photos, motion clips or external texture libraries. The project has not assigned a separate redistribution license to these models.

The [asset record](../assets/models/provenance.json) lists the generator, source paths and SHA-256 digests, conversion steps and file sizes. The following table identifies the editable sources for each group of project-authored models.

| Models                         | Primary sources                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Heartstone and sigils          | [Reliquary](../apps/client/render/world/reliquary.ts), [shrines](../apps/client/render/world/shrines.ts) and [living relic](../apps/client/render/world/livingRelic.ts)                                                                                                                                                                                                                          |
| Heroes, weapons and companions | [Faces](../apps/client/render/actors/faces.ts), [costumes](../apps/client/render/actors/costumes.ts), [weapons](../apps/client/render/actors/weapons.ts), [companions](../apps/client/render/companions/companions.ts) and [actor poses](../apps/client/render/actors/actors.ts)                                                                                                                 |
| Service staff and visitors     | [Portraits](../apps/client/render/actors/portraits.ts), [uniforms](../apps/client/render/actors/uniforms.ts), [tools](../apps/client/render/world/instruments.ts), [trades](../apps/client/render/world/trades.ts) and [errands](../apps/client/render/world/errands.ts)                                                                                                                         |
| Enemies, bosses and defenses   | [Bestiary](../apps/client/render/bestiary/bestiary.ts) and its creature families, [motion](../apps/client/render/bestiary/bestiary-motion.ts) and [fortifications](../apps/client/render/defenses/fortifications.ts)                                                                                                                                                                             |
| Terrain and structures         | [Valley](../apps/client/render/world/valley.ts), [landscape](../apps/client/render/world/landscape.ts), [architecture](../apps/client/render/world/architecture.ts), [crossings](../apps/client/render/world/crossings.ts), [machinery](../apps/client/render/world/machinery.ts), [gardens](../apps/client/render/world/gardens.ts) and [guildhalls](../apps/client/render/world/guildhalls.ts) |

The [lockfile](../package-lock.json) records the package versions. The following licenses apply to the software used to render and package models.

| Dependency                                                    | Role                                           | License    |
| ------------------------------------------------------------- | ---------------------------------------------- | ---------- |
| `@babylonjs/lite` 1.48.0                                      | WebGPU engine, render tasks and glTF animation | Apache-2.0 |
| `@gltf-transform/core` and `@gltf-transform/extensions` 4.5.1 | GLB serialization and compression extension    | MIT        |
| `meshoptimizer` 1.3.0                                         | Mesh stream encoder, decoder and simplifier    | MIT        |
| `ktx-parse` 2.0.0                                             | KTX2 reader and writer                         | MIT        |
| `sharp` 0.35.6                                                | Offline WebP atlas export                      | Apache-2.0 |

### Equipment artwork

The [weapon recipes](../apps/client/render/actors/weapons.ts) share their grips, moving parts and effect sockets between the field and the Codex. [Equipment](../apps/client/render/actors/equipment.ts) stages these models and the ten armor and accessory families for drops, merchant reveals and icons. [Metalwork](../apps/client/render/actors/metalwork.ts) adds the tier-specific trim. A weapon's elemental stone and the player's skin remain independent of that finish.

The [icon exporter](../scripts/equipment.ts) samples the actual triangles, depth, normals and materials at four times the tile resolution, then shades and downsamples them into five WebP sheets. Sharp processes the sheets during export only. The client uses the [same cell lookup](../apps/client/ui/equipmentArt.ts) for all five. The bag, gear rack and pickup cards use the same illustrations. See the [art record](../assets/illustrations.json) for the source and the archived early concept.

### Symbol icons

Abilities, pets, defenses, weapon moves and boss powers each show one ivory symbol on dark glass, like the line symbols in the rest of the interface. Lists pick a symbol per [ability](../scripts/abilityArt.ts), [pet](../scripts/petArt.ts), [defense](../scripts/defenseArt.ts), [move](../scripts/techniqueArt.ts) and [power](../scripts/powerArt.ts). [One renderer](../scripts/iconShapes.ts) engraves them all. Abilities and defenses have a faint glow in the color of their hero. Symbols sit above the center because key labels and build prices cover the bottom of an icon.

The [symbols](../assets/symbols.json) come from Game-icons.net under CC BY 3.0, except the otter and the moth. The license asks for credit, so when adding one, record its artist there, in the [notice](../apps/client/public/licenses/icons.txt) and in the credit under Settings, Interface.

Ability cells follow the `icon` field in the [ability catalog](../packages/content/abilities.ts). The other sheets follow catalog order. After changing a symbol run its `npm run assets:abilities`, `assets:pets`, `assets:defenses`, `assets:techniques` or `assets:powers` command. Changes to the renderer need all five. Then look at every hotbar, build bar and Codex list with `npm run test:hud -- --abilities`, adding `--touch` for the phone layout. `--moves` and `--powers` show the last two sets.

## Regeneration

From the repository root, after installing the locked dependencies, run the following.

```sh
npm run assets
npm run assets:equipment
node --import tsx --test tests/art-assets.test.ts tests/art-equipment.test.ts tests/art-loot.test.ts tests/art-showcase.test.ts tests/art-weapons.test.ts
```

Regenerate the icon sheets when changing item geometry, finishes, poses, materials or atlas ordering. For a stationary WebGPU comparison use `ART_SIZE=580x500 node --import tsx tests/art/capture.ts weapon3stillplatesingle weapon3tier7stillplatesingle equipment2tier7stillplatesingle`. The first number is the weapon or slot ID. The optional tier is the inventory rarity. Leave off `single` for multisampling. Use `hero0held13tier4pet2stillplate` for a Vanguard with a Legendary sword and shield or `hero4held10tier7pet0stillplate` for a Reaper with Divine daggers.

[The exporter](../scripts/assets.ts) hashes the renderer source files. Regenerate after changing model or renderer code, even when the binary assets are unchanged. Keep the uncompressed reference, provenance file, [catalog](../apps/client/public/models/catalog.json) and catalogued files together in a revision.

- [reliquary.ts](../apps/client/render/world/reliquary.ts) defines the Heartstone in metres. The pivot sits at the center of the floating lens. The GLB contains the Lens, Inner, Outer and Wakes meshes, two effect sockets and the 36-second Ascendant clip. Four rotations and four translations are keyed at 20 Hz. The Wakes material uses alpha blending.
- The exporter validates normals and positions, removes zero-area faces, welds matching vertices and writes [Heartstone.reference.glb](../assets/models/Heartstone.reference.glb). The runtime copy uses `EXT_meshopt_compression`. Standard vertex colors support inspection in ordinary glTF viewers.
- The two KTX2 textures contain linear RGBA8 data compressed with ZLIB. A 32 × 32 palette stores pigments and material IDs, addressed by texel-centered UVs. A 256 × 256 repeating texture stores brush, grain and surface detail. Both decode locally.
- [model-bank.ts](../apps/client/render/core/model-bank.ts) checks catalog fields, byte counts and digests before loading. Babylon Lite reads the GLB and evaluates the animation. Instances share one set of mesh streams and animation transforms. Missing or incompatible files fall back to the same shape and texture generators used by the exporter. WebGPU remains a requirement for 3D gameplay.
- Characters, pets, structures and terrain are generated from their editable recipes at runtime. Their body dimensions, armor, gestures, colors, room levels, routes and surfaces can change independently. No DCC application or remote asset service is needed to edit them.

## Scene behavior

[The public interface](../apps/client/render/core/api.ts) takes positions in metres. Positive Y is up, positive Z is forward and positive X is right. Yaw turns toward positive X and pitch aims up. Camera angles are radians except for vertical field of view, which is in degrees. Projected labels and input rays use CSS pixels, independent of resolution scale.

[The renderer](../apps/client/render/core/pipeline.ts) groups repeated geometry by model, detail and render pass. A model key must include every option that changes its mesh or baked color. Joint matrices supply the complete transform for each rigid segment. The pipeline uses a reverse-depth directional shadow map, a single HDR world pass, screen-space water reflections, bloom and final color grading. Low effects reduces model detail, particles and screen-space shading. Reduced motion keeps gameplay cues while stopping ambient motion.

[Foot placement](../apps/client/render/actors/locomotion.ts) advances by the horizontal distance traveled. The support leg moves back at the same rate as the body moves forward. Toe and heel samples follow stair treads, ramps and the deck below the actor. Two-bone inverse kinematics reconnects hips and ankles. The simulation owns the continuous movement envelope, even on a visibly stepped approach. Loose hair and tail tips use the same deformation in both the shadow and color passes.

The [hero motion controller](../apps/client/render/actors/hero-motion.ts) layers class-specific breathing, weight shifts, gaze and attack recovery over the shared stride. The [face rig](../apps/client/render/actors/faces.ts) moves the eyelids independently from the pupils. Heroes, residents and visitors share [blink timing](../apps/client/render/core/blink.ts) with staggered starts. [Companions](../apps/client/render/companions/companion-motion.ts) have their own blink cadence and advance their gait using the distance they actually travel after following the player. Reduced motion keeps the eyes open.

The hands are a separate mesh from the costume, keyed by grip, because they are the only part that changes shape with a weapon. Keep other weapon-dependent geometry out of the costume so a swap stays cheap.

Each hero has a separate movement pose. Vertical velocity drives the knee tuck in the air and the compression on landing. During a slide the [shoulder camera](../apps/client/render/core/camera.ts) and local hero share one crouch animation. The coat panels fold independently of the belt. The [movement tests](../tests/art-motion.test.ts) exercise these transitions at several refresh rates and check cloth clearance across all six classes.

The [speed lens](../apps/client/render/core/speedLens.ts) widens the view above a sprint, sinks it on a landing and rolls it around the sightline. It never turns the aim ray. Camera shake scales it, and steady, fixed and reduced motion views switch it off. The [wake](../apps/client/render/core/wake.ts) leaves dust behind a slide and streaks beside a hero faster than a sprint. Both read only the drawn motion. The [speed tests](../tests/art-speed.test.ts) check them.

[Enemy strides](../apps/client/render/bestiary/bestiary-motion.ts) use distance and model scale. Fast runners shorten the contact phase so their feet can travel farther between steps. The knee solver samples the heel and toe on road grades and stair treads. Wingbeats drive the rise and fall of flying beasts. The outer wing trails the inner section around a shared wrist pivot. A frozen enemy holds its pose until it thaws. Attack recovery starts on the end of a server warning and lasts longer for heavy enemies. The [rig tests](../tests/sim.render.test.ts) check boots, paws, freeze transitions and attack timing.

[The level layout](../packages/content/layout.ts) supplies the roads, portals, bridge spans, approaches, canals, switch positions and NPC coordinates. Road and curb triangles share the same boundaries and world-space stone pattern. Crossing bridges remain solid in the tactical view, while upper walkways become translucent to reveal routes below. Selected coverage sectors and warning circles project onto upward-facing terrain and water. Range uses three-dimensional distance and the arc uses horizontal yaw. The sector is a range guide. Actual targeting also considers line of sight, enemy type, effects and equipment bonuses. A geometric warning remains available if all 16 projection slots are occupied.

On desktop, [Tactical](../apps/client/ui/tactical.tsx) measures the gap between its side panels on layout changes. The [camera](../apps/client/render/core/camera.ts) keeps raised gates and their labels clear of both panels, including when a player limits the HUD width on an ultrawide screen. Touch layouts supply the space between their own toolbars. Drawing and placement use the same camera rays. Large maps on tall displays can place the eye more than 480 m above the field. The tactical near and far planes follow the camera height to keep the floor visible and retain depth precision at road markings. The ordinary lens is restored on exit.

[Scouting](../apps/client/render/world/scout.ts) draws the same cutouts, landmarks, grades and lane paths as combat inside an orbitable table. Numbered gates and lettered Heartstones project from world coordinates. [Regional materials](../apps/client/render/core/terrain-shader.ts) use the local surface orientation for grain and world coordinates for continuous paving. Check the same stone or ice face as the preview rotates. A pattern sliding with the camera indicates a coordinate-space error.

The [mission report](../apps/client/ui/results/battlefield.tsx) reuses the table with the run's seed and each region's recorded switch state. The camera fits the Overview window. Gate, defense and Heartstone pins project from that frame in order. Only the final region retains tower placements. The table scales each surviving defense's joints, attack sector and blind radius together. Survival shows entry points because enemies follow the party.

[Kill density](../apps/client/render/world/killDensity.ts) converts the server’s 16 × 16 grid into one byte per cell. Rows increase along +Z and columns along +X. Zero stays empty. A square-root scale runs from one kill in violet to the region’s peak in gold. The [terrain shader](../apps/client/render/core/density-shader.ts) interpolates these samples in the plane of the table, with a bright dot at each occupied cell center. The field follows sloping decks, landings and the Crown Hall runner. It shares the terrain pass and uploads the grid only when the layer is active. The [inspector](../apps/client/ui/results/heat.tsx) reads the original integer counts. Each count covers a square of the map, so its dot can sit beside a narrow lane. The [report tests](../tests/art-report.test.ts) exercise projection and picking as the camera rotates and tilts.

[Groundwork](../apps/client/render/world/groundwork.ts) builds [static terrain](../apps/client/render/world/ground.ts) in a worker. Put a mesh there when it depends only on the layout, region, detail and tactical view. The battle keeps its previous ground until a replacement arrives, and a new map holds the last picture. Captures that step their own clock pass a `Groundwork` without a worker.

[Terrain change effects](../apps/client/render/world/terrain-shift.ts) compare confirmed states, skip the first frame and suppress debris with reduced motion. The lift platform remains visible at its physical position in every motion setting. [The terrain guide](Environment.md) covers the shared geometry, direction of travel and visual checks at the outer gates.

### Edge quality and frame cost

**4× anti-aliasing** is on by default. WebGPU renders matching multisampled `rgba16float` color and `depth24plus` depth. Opaque geometry, the sky, transparent layers and light motes share that pass in order. One resolve feeds the single-sample post-processing chain. Turning off the setting rebuilds the surface at one sample in the same game session. [The graphics scenario](../tests/browser.graphics.ts) observes the actual attachments, filters and settings transitions.

The [surface scale](../apps/client/render/core/resolution.ts) follows pixel density within a budget. A touch screen can use up to 2× density, subject to a 2.1 million pixel ceiling with multisampling. Desktop allows 8.3 million pixels at four samples. Both axes stay below or at 8,192 pixels. Keep controls, projected labels, map markers and hit tests in CSS pixels through a resize.

The 256 × 256 repeating texture has nine mip levels with trilinear filtering and up to 4× anisotropy. Upload the four independent linear masks with no alpha premultiplication. [The shader](../apps/client/render/core/shaders.ts) takes gradients before branching by material so distant paving, wood and sloped surfaces use consistent detail. In the opaque path only batches with a foreground cutaway or dissolving actor need fragment discard. They use the masked shader with the same geometry and pose buffers. The preview rim uses depth writes to avoid interior edges showing through the model.

The [Open World floor](../apps/client/render/world/fieldSurface.ts) samples colour and road coverage every metre on the shared terrain triangles. Reserve material values 64 through 124 for the blend from turf to road before adding the terrain flag. The [scene shader](../apps/client/render/core/shaders.ts) separates that weight from the material before interpolation. Keep the [brush strokes and pebbles](../apps/client/render/core/field-shader.ts) aligned across the kilometre wrap in both directions. Use the [paint tests](../tests/art-field-paint.test.ts) and check the verge at Greenvale crossroads and the ice at Frostpass from riding height.

### Defense models and animation

[Fortifications](../apps/client/render/defenses/fortifications.ts) selects a chassis, class foundation, tier, branch and evolution. [The motion code](../apps/client/render/defenses/defense-motion.ts) derives a normalized cycle for each of the 24 kinds from the server activation tick. It never advances combat timers. The Codex demonstrates the same poses at regular intervals. Selecting a variant or pressing **Replay** resets the local preview clock. The preview camera fits the moving model into the visible window between the menu panels. Reduced motion hides Replay and holds the mechanism at rest while the server continues resolving attacks.

- [Gun bores](../apps/client/render/defenses/turret-forge.ts) share their coordinates with the flash and projectile effects. Recoil follows the moving aim joint. Each ballista string joins a moving limb to the same sliding nock.
- The trench raises three rows in sequence. The overhead rack drops its middle row first and can emit from six distinct arrow tips. The snare closes its jaws and the poison vent opens each slat.
- The banner unfurls, the repair station pumps its cylinders and the two lanterns swing from independent pivots. A direct tether follows its own lantern. The bone guard lifts its shield as it swings and the grave gate raises its bars ahead of its seal.

[Sloping foundations](../apps/client/render/defenses/defense-site.ts) fit the rise of the stair below the footprint. A level cap supports the chassis independently of its yaw. Placement, route checks and attack range still use the server anchor. [The tactical map](../apps/client/play/tacticalMarkers.ts) uses the equipped firing profile, tier and mount, including the inner mortar exclusion. See [replication](Replication.md) for private slot data, ownership and firing events.

Run `node --import tsx --test tests/art-fortifications.test.ts tests/sim.render.test.ts tests/sim.combat.test.ts` to check model budgets, live activations, moving joints, contact points and reloads. These fixtures use the same WebGPU geometry as the Codex and missions.

```sh
node --import tsx tests/art/capture.ts fortificationssize1088x1632 fortifications-grown-size1088x1632 fortifications-time12-size1088x1632
node --import tsx tests/art/capture.ts build0stairsmidturret10tier5size1280x720 build1bridgeturret16 build2millwidealtstill
```

### Menu staging

[Showcase timing](../apps/client/render/core/showcase.ts) coordinates the hero's breathing, weight shifts, glances and pet responses. [Menu staging](../apps/client/render/core/menus.ts) places the actual equipped weapons, paired items and companion. Portrait framing tracks the hero's head and reverses the camera move when switching back to full body. Reduced motion removes the transition, holds open eyes and keeps the model inspectable. The title, roster, camp and Codex render live geometry.

[Costume cuts](../apps/client/render/actors/costumes.ts) set chest, shoulder, arm, cuff and boot profiles independently by class. Leather has a distinct grain response. Cloth folds and stitching follow their parent joint. The long front panel on the Arcanist and Reaper has its own attachment at the waist, which rises over the leading knee. [Fit tests](../tests/art-tailoring.test.ts) exercise all six classes, body shapes, ancestries and levels of detail.

The second jump adds one sequence, simulation tick and facing-relative direction to the airborne body. [Flip presentation](../apps/client/render/actors/flip.ts) starts from that edge once, using the interpolated clock for peers. A 540 ms tuck and turn rotates the entire rig around its centre, including weapon sockets. An early landing accelerates the remaining rotation. Collision, camera and the firing ray remain independent of that transform. [Flip tests](../tests/art-flips.test.ts) include prediction, grip transforms and a two-player mission.

[Showcase tests](../tests/art-showcase.test.ts) exercise pose timing, framing and clearance. [Weapon tests](../tests/art-weapons.test.ts) check rendered geometry including the sword inlays. Inspect real renders for all 15 weapon families, including both hands for dual wielding and the shield for sword and shield. Verify the hands, face and pet stay clear of overlays as the camera moves.

### Living menu scenery

[The menu gesture controller](../apps/client/play/realms.ts) saves the index and discovery bits in `relic.realms.v1` on this device. [Input handling](../apps/client/play/realmControls.ts) excludes controls and vertical scrolling. Both menus use the same [scene catalog](../apps/client/render/world/realms/index.ts). Its module loads asynchronously during renderer startup. A settled frame submits one scene. During a crossing, the outgoing and incoming scenery share a sky, interpolated light, depth buffer and two complementary shader masks. Each layer moves at its own rate for parallax. The existing model cache owns the geometry. The hidden battle uses local poses and sockets with the selected hero, without joining a room.

[Scenery](../apps/client/render/world/realms/scenery.ts) prepares unvisited neighbours in a temporary worker. At most two sets of vertex data wait in memory. A first visit consumes the transfer and uploads the visible geometry. If the worker is unavailable or the player moves faster than it can finish, the same recipes run on demand. Leaving the menu discards pending data and stops its worker.

Every interactive prop projects its target through the current camera into CSS pixels. A seed and local clock vary the timing of rare visitors. Reduced motion holds the view still and retains light feedback for interactions. Low effects reduces the number of particles and background actors. [Landscape tests](../tests/art-realms.test.ts) check the visible scenes, their geometry, projected hits, responsive framing and model reuse.

To inspect individual scenes, append `realm0` through `realm5` to a title or camp fixture. Add `passage` for the midpoint of a crossing or `secret` with an optional zero-based target index for an interaction.

```sh
ART_JPEG=1 node --import tsx tests/art/capture.ts titlerealm0 titlerealm1 titlerealm2 titlerealm3 titlerealm4 titlerealm5
ART_JPEG=1 node --import tsx tests/art/capture.ts campfourrealm3secret1 titlerealm4passage camp0solorealm5low
```

### Cameras and combat

The [camera director](../apps/client/render/core/camera.ts) positions the active camp party according to deck size and screen aspect. The game projects the badges from the same world positions as the heroes. The boss entrance frames the opponent at its gate, allowing for the widest part of its pose on narrow screens. During that shot [mission rendering](../apps/client/render/core/mission.ts) omits foreground actors that cover the boss. The shoulder camera keeps tracking the hero in the background. When the introduction closes, the view cuts directly to the live camera so the lens never travels through intervening walls. Fixed camera, reduced motion, build and overhead modes bypass the entrance. The simulation and target list stay unchanged.

During target lock, the shoulder camera rises as the target approaches. It aims at the live target from that position, keeping the camera clear of the ground when the hero looks nearly straight up. A close boss also gets room in a zoomed view, subject to wall clearance. Character and tower meshes between the eye and the hero fade with a common screen-space pattern across their limbs and equipment. Repeated surfaces cannot stack into an opaque obstruction. The shader keeps each object's original geometry and shadow. The cutaway leaves terrain, sight checks, attack warnings and the tactical view unchanged.

[Tracer ribbons](../apps/client/render/core/ribbons.ts) clip at the near plane and use separate widths at their ends. This keeps crossfire narrow even when one endpoint passes directly beside the shoulder camera. The [shader](../apps/client/render/core/shaders.ts) softens the edges and dims the portion near the reticle. Sustained beams have a wider core. A hit still occurs at the point and time reported by the simulation. The same camera projection limits the size of lever diamonds at short range.

The [release animation](../apps/client/render/defenses/discharge.ts) follows one shot per input sequence. Local input immediately drives the grip, recoil and [weapon effects](../apps/client/render/actors/arms.ts). A matching server confirmation updates the firing interval without a second muzzle flash. Remote characters use the confirmed shot. The barrel socket emits a brief crown of powder, staff casts project an expanding glyph and melee strokes trace a tapered arc from the moving blade. Kneeling heroes can still fire. The lens impulse follows the sightline so recoil preserves the centre ray. Steady, fixed and reduced motion modes disable camera kick. The melee camera can pass through the defensive crystal at spawn. Its animated mesh disappears when the lens overlaps the crystal, retaining the light and floor markings.

[Melee poses](../apps/client/render/actors/melee-motion.ts) follow the 38-tick primary attack window. The first cut carries into a rising backhand. The Greatsword finishes overhead, while Sword and shield finishes with a thrust. Holding block brings the shield forward and ends the swing. The shield recoils only when the server confirms an interrupted attack for the same hero on the guard tick. Dual daggers alternate hands before a paired finish. The hips lead the shoulders and hands while the hero's feet stay planted. Each active blade draws its own trail through at most 20 recent tip positions. Reduced motion shortens the swing, replaces the trail with a glint and holds the guard steady.

The [weapon mechanisms](../apps/client/render/actors/weapons.ts) share sockets with the hands and effects. The bowstring meets the drawing hand, a fired bolt clears the crossbow rail and the rifle magazine moves with the loading hand. Minigun barrels keep spinning between shots and coast to a stop. A shot that ends a wave can finish its animation during the transition to preparation or victory.

The [shockwave](../apps/client/render/core/effects.ts) follows the downstroke of a confirmed heavy attack. Ground Slam spreads in a ring. The hammer sends a fan forward along the direction reported by the server. Reduced motion shows the outline at its final size. Both effects expire on the server's schedule.

[Confirmed contacts](../apps/client/render/core/impacts.ts) use the simulation's [impact data](../packages/content/impact.ts) for the hit point, direction, material and outcome. Shield deflections, armor chips, wood splinters and warm sparks use different shapes or colors. Pellets striking the same target on one tick share a single burst. Local weapon hits, weak points and interrupted attacks receive priority. At most 32 visible contacts receive particles per frame, including at most 11 with extra detail. Low effects limits the total to 12 and omits brass, smoke and chips. Reduced motion retains a small stationary flash. An open-air miss never generates a hit response.

[Weapon contact shapes](../apps/client/render/core/contact-forms.ts) stay anchored to the confirmed hit when particles are off. The rifle leaves paired cuts, the shotgun a fan and the minigun three turning fins. The bow and crossbow use feather and bolt silhouettes. The greatsword, hammer and shield use a slash, a wedge and a guard. [Sniper fractures](../apps/client/render/core/weapon-impact.ts) spread in four directions across the plane perpendicular to the shot. Reduced motion holds each shape steady as it fades.

[Ultimate effects](../apps/client/render/core/ultimates.ts) follow the catalog ID on confirmed cast and strike events. Citadel unfurls golden wings, Falling star strikes an ice field, Sky battery fires from a storm above the target and Wild hunt curves arrows into the pack. Night parade draws wisps inward and Transmutation follows each replicated element. Hero poses keep the hands on the weapon and yield to aim, firing, blocking and reloads.

The [magic renderer](../apps/client/render/core/magic.ts) bends a shared strip along each path. The shader uses the brush texture to animate light along the strip and through the surrounding clouds. Only the caster's view changes the sunlight during a cast. Low effects uses eight segments per trail and fewer particles. Wild hunt draws at most 32 visible targets with extra arrows for ten of them, or one arrow each for up to 12 targets on low effects. Reduced motion and the tactical view use stationary markings.

The [defeat animation](../apps/client/render/bestiary/bestiary-reactions.ts) reuses the last visible enemy pose. Its limbs fold and the body falls along the incoming strike direction. Bind-space noise dissolves the original opaque mesh and lights the broken edges, while fragments fall and small motes rise. This keeps the original mesh batch and avoids compiling a second body for every hit or defeat. Both reduced motion and low effects simplify the sequence.

### Combat effects

The [simulation](../packages/sim/abilities.ts) identifies a cast by the existing summon event ID. The optional ability or pet ID, deck slot and parent cast ID keep the gesture and its phases together. Beams carry their confirmed endpoints and half-width. [Weapon detonations](../packages/sim/weapons.ts) carry the splash radius and horizontal heading in 256 steps per turn. The server sends no individual particles. A visual seed uses the effect ID and a fixed particle index. Fire, frost, lightning and poison keep their catalog IDs. Other [motifs](../apps/client/render/core/elemental.ts) describe the art.

The [Arcanist](../apps/client/render/core/arcanist.ts) raises ice from the floor, connects confirmed targets with arcs, focuses a solar lance through prisms, pulls fragments into a collapsing core and calls down a meteor. The left palm follows the current caster. Shots, movement and the cast blend in the existing rig. A switch of hero or the caster leaving cannot move a delayed attack. The meteor follows its mark for 22 ticks. Only the authoritative explosion starts an impact. An expired or rejected action has no pending client timer. Joining during an effect evaluates its current age. Missing metadata falls back to the existing event kind. The [other five classes](../apps/client/render/core/hero-spells.ts) share a [set of meshes](../apps/client/render/core/spell-forms.ts) and use separate cast and impact sequences. Split shot has one bow flourish and seven independent server traces. Overlapping Sky batteries share atmospheric layers while bolts retain their own endpoints.

[Companion commands](../apps/client/render/core/companion-commands.ts) use the current pet’s head joint if owner, deck slot, companion and cast still match. An old world-space impact stays at its original location. A [ranger's working area](../apps/client/render/core/companion-posts.ts) is drawn from the player's `petPost`, so late joiners see it too. The mission view flies the companion there and back, and the Trickster borrows its hero's rig. [Movement](../apps/client/render/core/traversal.ts) uses one optional seat record after a successful [movement step](../packages/sim/move.ts). The grapple anchor comes from the same collision query, teleport uses the end of the actual sweep and the slam contact uses the landing tick. A held wall run or glide needs only one record until the server confirms release. No extra simulation event ID is spent. Sparse status expiry ticks keep roots and marks on visible, living enemies for late joiners. Player buffs follow the live buff list.

The [camera impulse](../apps/client/render/core/combat-feedback.ts) rotates around the forward ray by at most 0.005 radians, with a tighter cap while aiming. Only the strongest active impulse contributes. Switching heroes drops the old gesture and travel cue. Weapon recovery moves both wrists with the weapon. Enemy hits and flinches still require a confirmed contact.

[Heavy hits](../apps/client/render/core/heavyHit.ts) weigh each confirmed contact of the local player from the weapon interval and the outcome. A weight of at least 0.35 freezes the hero's attack animation and the struck enemy for 2 to 3.4 ticks. The enemy then returns to its confirmed path over 4 ticks, and its flinch starts when the freeze ends. Aim, camera direction, movement and the simulation never pause. Ten ticks must pass between freezes. Joining, travel or a gap in snapshots sets a new baseline, so an old hit is not replayed. Reduced motion and the overhead view skip the freeze. [Controller vibration](../apps/client/play/rumblePulse.ts) uses the same weights, at most one pulse per snapshot, and also reports losing more than 3% of maximum health.

The [surface response](../apps/client/render/core/surface-response.ts) samples walkable height, grade, side faces, water and local paving. Wood splinters, stone cracks, foliage, powder, sparks, sand and ripples are cosmetic. Unknown materials use neutral chips. Temporary scorch marks follow a moving lift, fade within 3.9 seconds and clear between layouts. A blast in open air only leaves ground marks if it reaches a nearby supported face. Short edge strokes follow the intersection of a sphere with the floor. Melee sectors retain their horizontal radius.

[Elemental reactions](../apps/client/render/core/detonation.ts) share the originating blast’s lighting in a crowd. Each affected target keeps a small animated body, even with particles disabled. Ignitable gas has rising drops and a broken edge at its horizontal trigger radius. A Poison Vent uses its three-dimensional tower range. Both use the server’s lifetime. An ignition removes the gas on the same tick as its explosion.

[Explosions](../apps/client/render/core/fireball.ts) from weapons, defenses and enemies share one set of effects. Up to nine flat cards burst outward and roll upward. The [shader](../apps/client/render/core/shaders.ts) gives each card folded noise, a cooling core and soot lit from the sun’s side. The card color packs its age, a seed and one of seven tones, so fire, frost, lightning, poison, arcane, dust and snow use the same mesh and batch. A pressure front and a skirt of dust follow the floor. Smoke and embers last up to 1.2 seconds after the impact in a pool of eight entries. They never appear on low effects, with reduced motion or for a player who joins after the blast. An enemy blast draws its true damage radius in the warning color at full strength, whatever the friendly effects slider says. A broken defense throws its own stone, timber and iron.

The [combat pass](../apps/client/render/core/combat-budget.ts) prioritizes local abilities and merges nearby lighting requests. Initial intensity weights run from ordinary defense activations (15%), remote shots (25%), companions (35%), defense shots in flight (36%), defense explosions (45%) and local shots (50%) to remote skills (55%), local skills (75%), remote ultimates (80%) and local ultimates (100%). Distance and overlap in a 12 by 8 screen grid reduce detail. A tower activation adds a short elemental kick at its base. During crossfire, secondary bolts use a single bent mesh between their confirmed endpoints. Several simultaneous detonations share a detailed impact with smaller accents at the other locations. Enemy tells, hostile projectiles, objectives, loot and the HUD stay outside the friendly budget. Enemy explosions share the budget at the highest priority. Fire and smoke soften near the reticle and in front of prominent visible subjects.

| Friendly effects per camera      |      Low |   Medium |      High |
| -------------------------------- | -------: | -------: | --------: |
| Instances                        |      384 |    1,024 |     2,048 |
| Light requests                   |        1 |        2 |         4 |
| Particles / debris               | 128 / 24 | 384 / 64 | 768 / 128 |
| Transparent triangles            |   12,000 |   32,000 |    64,000 |
| Estimated screen areas           |      0.5 |        1 |       1.5 |
| Scorch marks                     |        6 |       16 |        32 |
| Detailed blasts                  |        2 |        5 |        10 |
| Draw allowance including shadows |       20 |       40 |        65 |
| CPU / GPU targets in ms          |  0.6 / 1 |    1 / 2 |   1.5 / 3 |
| Buffer target in MiB             |        8 |       16 |        32 |

The first eight rows are submission limits. Screen area estimates the combined projected footprints of the submitted meshes. Actual overdraw depends on visibility, blending and fragment coverage. The [pipeline](../apps/client/render/core/pipeline.ts) prewarms the [shared meshes](../apps/client/render/core/combat-shapes.ts) and batches their poses. It accepts up to eight lights for the whole scene. The combat counters estimate mesh and stream storage, count each friendly batch and time CPU preparation. The GPU timer, when available, covers the entire frame. Isolate the cost of effects with matched frames on the same adapter. A zero timestamp cannot establish GPU performance.

Auto begins at medium. It reduces detail after a second of sustained pressure, restores a step after five seconds of headroom and holds each level for at least three seconds. The target is 60 fps with a 30 fps floor on slower touch devices. **Reduced effects** selects low. **Reduced motion** suppresses casting gestures, moving fragments and combat lights. **Settings → Graphics** also exposes the three fixed levels. The five intensity sliders live in browser preferences. At zero particle density, primary meshes and range cues remain. A small static contact indicator remains when flashes are off. **Show performance** exposes the current combat counters under `combat` in the metrics sample.

### Playable interiors

The [chamber renderer](../apps/client/render/world/chamber.ts) builds the shell, piers, arches and decorations from [indoor plans](../packages/content/indoor.ts). [Crown Hall and Briar Cloister](../apps/client/render/world/cloister.ts) share signed stair contacts with travel. [Tidewheel Cistern and Prism Crypt](../apps/client/render/world/underground.ts) align their water channels, carts and rail markings with the combat simulation. The renderer caches a separate cutaway for Scout and tactical placement. The normal camera still respects the ceiling and can travel under the gallery.

The [terrain shader](../apps/client/render/core/terrain-shader.ts) selects paving by battlefield. Screen derivatives filter bevels across each seam. The wet basalt shader fades ripples with distance. Instance opacity uses flat interpolation, and the shader confines interpolated pigments to their packed range before lighting. The [resolution tests](../tests/art-resolution.test.ts) cover both opaque and masked shader variants. When WebGPU reports a fallback adapter, the client finishes the preceding submission before drawing another frame. Hardware devices keep pipelined submissions.

### Headquarters

The [fortress](../apps/client/render/world/fortress.ts) stages twelve open workshops around a central plaza. Four wisteria trees, planted banks and lily channels surround the Heartstone. The four paths cross the water on small bridges. The plaza shader filters narrow stone joints according to their screen footprint. At full effects, sunlight scatters along the view ray using the directional shadow map, including the moving branches, flags and residents. The home theme, time of day and weather remain independently selectable.

The [clock tower](../apps/client/render/world/gatehouse.ts) and [throne hall](../apps/client/render/world/castle-hall.ts) flank a continuous route through the Armory. The [shared plan](../packages/content/castle.ts) places the jambs, vaulted passage, balcony, stair flights and dais. Keep the view through the aisle clear of staff and displays. The map camera includes the north wing and the overhead view cuts away roofs.

[Resident poses](../apps/client/render/world/people.ts) tie the worker's hands to the tools. The smith raises his hammer, strikes and rebounds as hot metal throws sparks. The librarian tracks and turns a page, and the market vendor handles coins beside a steaming dye bath. The [workshop props](../apps/client/render/world/workdays.ts) include a hanging textile, a quench bath and a moving balance. Each worker is present from the first visit. The workshop walls, posts and tree trunks share locations with simulation colliders. Individual tools, shelves, petals and other small dressing are visual details.

Town resident and visitor meshes use two detail levels. A [same-origin worker](../apps/client/render/core/details.worker.ts) builds nearby costumes while the current mesh continues to follow the same joint matrices. Vertices and indices transfer to the renderer when ready. If a browser cannot start a worker the original synchronous recipe remains available. The [mesh cache](../apps/client/render/core/details.ts) retains models during quick camera turns, removing the oldest inactive entries first. Its normal targets are 104 MB at full quality and 64 MB with low effects. Active geometry can exceed those targets.

[Townsfolk](../apps/client/render/world/townsfolk.ts) and service staff share a clock interpolated from the server tick. The [square](../apps/client/render/world/square.ts) schedules twenty named visitors and holds the selected visitor for a greeting. Heroes in town rest their weapons, even with practice dummies nearby. Aim, lock-on, combat actions and live opponents take precedence. Approaching a worker opens the view over the selected shoulder. Conversation frames the worker's eyes near the top third of the screen and keeps the right side clear for dialogue. The character remains animated in the workshop.

## Verification

The [focused tests](../tests/art-assets.test.ts) exercise the asset streams, finite rig vertices, steward joints, the smith's hammer strike, both planted soles of every hero at four headings and three speeds, the stair and bridge heights of all ten regions and the four plaza crossings. They check projection and ray intersections, camp slot spacing, boss reveals and occluders, close views of all twelve workers on both shoulders, weapon readiness, tracer widths and lever markers. The boss checks cover the last ticks of each entrance in landscape, ultrawide and portrait and test the projected tips of weapons and wings on phones. To inspect the end of the shot, return to play and a portrait entrance, run `ART_JPEG=1 node --import tsx tests/art/capture.ts arena0intro6lane0 arena0intro0lane0 arena6intro2lane0size390x844`.

For repeatable costume and expression checks, the [cast fixture](../tests/art/cast.ts) draws the game rigs on a neutral turntable. Pick a family and zero-based starting index, then add `-count3` for three subjects, `-side` or `-back` for fit checks, or `-face` to frame the head and hide the held weapon. Use `-t192` to sample frame 192 at 60 Hz. The [fit checks](../tests/art-fit.test.ts) test scalp coverage, materials and moving coat panels. The [expression checks](../tests/art-expression.test.ts) cover lid contact, gaze and reduced motion.

```sh
ART_SIZE=1440x540 node --import tsx tests/art/capture.ts cast-hero0-count3-wide cast-hero3-count3-wide-run-t18 cast-hero3-count3-wide-back
node --import tsx tests/art/capture.ts cast-hero1-face-eyes-front-t175 cast-hero1-face-eyes-front-t192 cast-hero1-face-eyes-front-t209
node --import tsx tests/art/capture.ts cast-pet0-count3-rare-age1-gear1 cast-staff0-face-count3-wide cast-visitor5-count3-run cast-foe7-run cast-boss6-tell
```

The [square tests](../tests/client.square.test.ts) additionally cover visitor routes and gestures.

The [combat rendering tests](../tests/art-combat.test.ts) check all 15 weapon releases, acknowledgement timing, pellet grouping, incoming direction, material cues, misses, sightline stability, kneeling fire, camera clipping and the lifetime of a defeated actor. The [weapon pose tests](../tests/art-weapon-motion.test.ts) check grip, reach, floor clearance, planted feet and moving parts. The [firing fixture](../tests/art/firing.ts) supplies controlled events at normal play distance. In a scene name, `salvo` selects the weapon index, `mob` selects the target and `age` selects how many display frames after firing to expose the image. Use `chain2` or `chain3` to play through the earlier attacks, `beam` for alternate fire or `guard` for a held shield. Optional flags include `weak`, `kill`, `still` and `low`.

The [spell tests](../tests/art-spells.test.ts) also cover delayed and rejected casts, deltas, duplicate delivery, hero changes, every weapon mode, surfaces, quality switches and simultaneous ultimates. The [cast fixture](../tests/art/spells.ts) holds enemy movement and the spawn queue while the simulation resolves attacks. Use `battle` for the moving first wave with ordinary player inputs, live spawns and confirmed kills. Both use the WebGPU mission view. Tick zero is release. A filename of `008.png` is tick zero because the sequence includes eight lead-in ticks. Add `VFX_LABELS=1` to capture the game's aiming sight, floating labels and minimap. This view omits menus, skill controls and resource panels.

```sh
node --import tsx --test tests/art-spells.test.ts tests/art-combat.test.ts tests/art-rollout.test.ts
node --import tsx tests/art/spell-capture.ts battle@0,13,23,26,31 spell4@6 spell5@3 spell6@5 spell7@10 spell25@18,23,26,30
VFX_RUN=compact VFX_SINGLE=1 node --import tsx tests/art/spell-capture.ts spell4lowsize390x844@7 spell25stillsize1024x768@18
VFX_RUN=labels VFX_LABELS=1 node --import tsx tests/art/spell-capture.ts crowd@20,24 spell25@22,26
VFX_RUN=overlap VFX_PROFILE=1 ART_METRICS_ONLY=1 VFX_TICKS=10,18,24,30 node --import tsx tests/art/spell-capture.ts crowd stars battery mixed
VFX_RUN=chain VFX_SINGLE=1 node --import tsx tests/art/spell-capture.ts ignition@14,36,51,54 ignitionlow@36,54
node --import tsx tests/art/spell-bench.ts
node --expose-gc --import tsx tests/art/spell-soak.ts
node --import tsx tests/art/spell-load.ts
```

The [roster tests](../tests/art-rollout.test.ts) exercise all 30 skills, 15 commands and six movement unlocks at high quality and with secondary effects disabled. Capture `spell0` through `spell29` or `pet0` through `pet14` in catalog order. Add `-form1` for a companion that leaves for its spot, as in `pet13-form1@30,33,36,40,46`. Use `move0` through `move5` for air dash, wall run, glide, grapple, slam and teleport. To inspect a grapple in flight and both phases of slam, run `node --import tsx tests/art/spell-capture.ts move3@4 move4@2,8`.

In `ignition`, three players aim fire, poison and fire rockets into the same group. Compare the active clouds at tick 36 with the moment the third rocket ignites them at tick 51. The hostile ground warning stays visible throughout the chain.

The [capture tool](../tests/art/spell-capture.ts) uses port 5308. It writes frames and metrics to `.artifacts/vfx/` under the selected run name. Omit the ticks to capture a sequence at 30 samples per simulated second. Append `near`, `far`, `observer`, `inside`, `low`, `med` or `still` to a scene name for different views or levels. Use `weapon4` for the rocket or `weapon14alt` for a remote grenade. `crowd` staggers eight Arcanists. `stars` fires eight meteors together. `battery` schedules 96 orbital strikes. `mixed` combines all six ultimates across eight heroes. Task profiling waits for GPU completion and reports the interval from the first to the last GPU task. Use metrics-only mode for elapsed times without PNG readback.

The [CPU replay](../tests/art/spell-bench.ts) takes three samples of 20 repetitions per scene after warmup. It records effect submission time, instance counts, unique batches, requested lights, transparent triangles and encoded 15 Hz snapshot deltas. The [15-minute endurance replay](../tests/art/spell-soak.ts) uses one camera, four presentations per replicated sample and a bounded recording. It checks every cap and compares retained heap after garbage collection. Both exclude the GPU, transport framing and full game loop.

The [load probes](../tests/art/spell-load.ts) submit the effects of staggered attacks from a full training defense budget and continuous weapon fire into a synthetic 240-enemy wave. They exercise all three detail levels, rapid changes, repeated companion requests and a concurrent hostile warning. The [eight-client test](../tests/browser.spells.ts) checks Falling star synchronization and a mid-Singularity reconnect on the [disposable integration server](CodeQuality.md). The battery scenario verifies 96 strikes with matching beams on each peer. The mixed scenario combines all six ultimates. Set `VFX_LATENCY=1` to delay one peer in any scenario.

```sh
node scripts/quality/integration.mjs --spells
VFX_SQUAD=battery node scripts/quality/integration.mjs --spells
VFX_SQUAD=mixed VFX_LATENCY=1 node scripts/quality/integration.mjs --spells
```

For device sign-off, compare three matched [browser benchmarks](Performance.md) on each adapter at the same resolution, sample count, settings, map and party size. Record average fps, 1% lows, frame times, memory, network load and draw counts. Investigate losses above 5% in average fps or 10% in the 1% low, increases above 5% in normal delta bytes, more than 2 MiB of retained heap growth in the endurance replay, or any missed warning, duplicate cast or wrong impact tick. Keep software and physical device results separate.

The [ultimate fixture](../tests/art/ultimates.ts) runs a cast against a stationary pack. Use `ult24` through `ult29` and set `age` in simulation ticks after the cast. Add `remote` to watch from a second player. For example, run `node --import tsx tests/art/capture.ts arena0ult24age9 arena0ult25age18 arena0ult25age27 arena0ult26age16 arena0ult27age7 arena0ult28age14remote arena0ult29age23`.

The browser fixture uses native WebGPU in an isolated headless Chrome profile. Use a debugging adapter only for an explicitly requested local test. Set `DEBUG_WEBGPU=swiftshader` to select the software adapter explicitly and `CHROME_EXECUTABLE_PATH` to choose a local Chrome binary. It starts Vite on loopback port 5308 and uses a local simulation snapshot. It needs no game accounts or database. The default capture size is 1280 × 720. Images and measurement logs are written to `.artifacts/art`. Set `ART_METRICS_ONLY=1` to skip image files.

```sh
node --import tsx tests/art/capture.ts models arena0fallback arena0resize tour
node --import tsx tests/art/capture.ts row rowrun rowrunside rowrunstrafe rowbeastback portrait2
node --import tsx tests/art/capture.ts build0 build0bad build0bridge build0stairs arena0western arena0water top0
node --import tsx tests/art/capture.ts arena0intro arena6intro arena0crossfire arena0crossfirebeam
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0salvo0age1 aim0salvo0age2 arena0salvo1weak arena0salvo0mob8 arena0salvo0kill
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0salvo9class0chain2age8 arena0salvo9class0chain3age10 arena0salvo13class0chain3age5 arena0salvo13class0guardage9
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0salvo13class0parryage6 arena10salvo9class0mob20age2
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0salvo9class0beamage13 arena0salvo12class0beamage13
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0salvo7beamclass1 arena0salvo9class0 arena0salvo12class0age5
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0shouldergap7 arena0shouldergap27 arena0shouldergap70
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0shouldergap591ally arena0shouldergap591passing arena0shouldergap591tower
ART_METRICS_ONLY=1 ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena0stressclashmeasure arena0stressclashsalvo0killmeasure arena0stressclashsalvo0killmeasurelow
node --import tsx tests/art/capture.ts arena10greeting arena10hall1 arena10hall9class3 arena10hall2talk
ART_METRICS_ONLY=1 ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena0stressbossmeasure arena0stressbossmeasurelow build0measure arena0stressclashmeasure
ART_METRICS_ONLY=1 ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena10fullmeasure arena10fullmeasurelow arena10hall1measure arena10hall9talkmeasure
ART_METRICS_ONLY=1 ART_SIZE=1440x900 node --import tsx tests/art/capture.ts titlemeasure camp0petmeasure portrait2measure world0measure boss0measure arena0intromeasure top0stressbossmeasure
ART_METRICS_ONLY=1 ART_SIZE=1920x540 node --import tsx tests/art/capture.ts arena0stressbossmeasurewide build0measurewide arena10fullmeasurewide
ART_METRICS_ONLY=1 ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena0walkmeasure arena10fullwalkmeasure
ART_METRICS_ONLY=1 ART_SIZE=1920x540 node --import tsx tests/art/capture.ts arena{0..9}measurewide
```

The `models` fixture loads both GLBs through Babylon Lite. It compares all vertex data and triangle winding, accepting cyclic rotations of each triangle's indices. Across 361 samples from 0 to 36 seconds including the loop boundary, the maximum absolute difference between the reference, compressed and generated pose matrices was 0.000000152. Both textures decoded successfully. The exported mesh has 8,753 vertices and 5,260 triangles. The GLB shrank from 516,824 to 224,356 bytes. An intentionally incompatible catalog activated both procedural fallbacks.

The `tour` fixture changes modes repeatedly on a single canvas. It covers the title, camp, hero preview, inspection, atlas, waves, tactical view, furnished headquarters, two NPC conversations, construction, a crowded battle and the return to camp. The resize fixture changes the surface dimensions and camera mode and checks that the original dimensions return.

## Performance measurements

The renderer ran in headless Chrome on Apple Metal (`apple metal-3`) at a 60 Hz presentation cadence. Each sample set skips the first 47 frames and measures the following 180. Frame time is the interval between consecutive animation callbacks. Submission time covers the renderer's JavaScript work in a frame. Both are in milliseconds. These measurements exclude the first model builds, server, transport and DOM interface. See [performance](Performance.md) for connected-client workloads.

A 1440 × 900 viewport renders at native size for missions. Menus and conversations automatically increase the internal size to 1968 × 1230 at the default quality setting. The separate 1920 × 540 viewport exercises a 32:9 aspect ratio. The table shows the actual render target and the draw count on the final sampled frame.

The crowded scene uses a synthetic snapshot with 120 ordinary enemies drawn from 20 species, a boss, 24 defenses, four heroes and four companions. The close formation moves the ranks toward the camera and uses only Grunts and Brutes, including all three variations of each. It omits the boss. The furnished headquarters includes 12 decorations, 16 resident heroes, 15 pets, 12 service staff and 20 visitors. The fixture advances the local town clock by a simulation tick every two frames. Camera culling still applies. These fixtures measure rendering load independently of game balance and the defense budget.

| Scene                               | Render target | Median frame | p95 frame | p95 submission | Draws |
| ----------------------------------- | ------------- | -----------: | --------: | -------------: | ----: |
| Crowded battle                      | 1440 × 900    |         16.7 |      17.2 |            1.7 |   216 |
| Crowded battle, low effects         | 1440 × 900    |         16.7 |      17.2 |            1.5 |   171 |
| Close formation                     | 1440 × 900    |         16.7 |      17.5 |            1.7 |   146 |
| Crowded tactical view               | 1440 × 900    |         16.7 |      17.5 |            1.4 |   160 |
| Boss reveal                         | 1440 × 900    |         16.7 |      17.5 |            0.9 |    57 |
| Construction                        | 1440 × 900    |         16.7 |      17.3 |            0.9 |    54 |
| Furnished headquarters              | 1440 × 900    |         16.7 |      17.5 |            2.0 |   373 |
| Furnished headquarters, low effects | 1440 × 900    |         16.7 |      17.5 |            1.6 |   347 |
| Approaching the smith               | 1440 × 900    |         16.7 |      17.3 |            1.1 |   118 |
| Market conversation                 | 1968 × 1230   |         16.7 |      17.5 |            1.1 |   117 |
| Title                               | 1968 × 1230   |         16.7 |      17.5 |            0.7 |    35 |
| Camp with four heroes and pets      | 1968 × 1230   |         16.7 |      17.4 |            0.7 |    48 |
| Engineer portrait                   | 1968 × 1230   |         16.7 |      17.2 |            0.5 |    13 |
| Atlas                               | 1968 × 1230   |         16.7 |      17.3 |            0.5 |    34 |
| Boss inspection                     | 1968 × 1230   |         16.6 |      17.5 |            0.5 |    11 |
| Crowded battle                      | 1920 × 540    |         16.7 |      17.5 |            1.6 |   216 |
| Construction                        | 1920 × 540    |         16.7 |      17.4 |            1.0 |    54 |
| Furnished headquarters              | 1920 × 540    |         16.7 |      17.5 |            2.0 |   401 |

The 1440 × 900 crowded battle used 46.58 MB of cached vertex and index buffers, up from 42.56 MB before the enemy art pass. The p95 frame interval changed from 17.5 to 17.2 ms. The more populated 1920 × 540 headquarters increased from 205 to 401 draws, and p95 submission time increased from 1.3 to 2.0 ms. Its p95 frame interval changed from 17.4 to 17.5 ms. At 1440 × 900, low effects reduced cached geometry to 19.39 MB in battle and 41.38 MB in furnished headquarters, down from 63.49 MB there at full detail. Buffer counts exclude render targets, textures, transforms and browser overhead.

An additional 32:9 pass used each region's default spawn and preparation state at 1920 × 540. Across the ten independent samples, the 95th percentile frame interval ranged from 17.1 to 17.6 ms. Submission time at the same percentile ranged from 0.8 to 1.4 ms. Every region loaded the packed model and textures and ran without reported browser or GPU errors. The last command uses Bash or Zsh brace expansion for scenes 0 through 9.

These 28 runs each averaged 60 frames per second when rounded to the nearest whole frame. Small differences near the refresh interval can come from browser scheduling. Results describe one Apple GPU. They cannot establish smooth movement or frame rates on other devices or a busy connected client.

### Combat feedback

The WebGPU firing captures at 1280 × 720 showed the muzzle and impact separately, a gold weak-point flash, a cyan shield deflection, a staff beam from the animated head, distinct sword and hammer arcs and a falling enemy with glowing edges. The melee capture exposed an overlap between the camera and the Heartstone at spawn. The repeated capture after culling showed the hero, enemy and swing clearly.

![The Cinder Marshal visible at point-blank range in the WebGPU camera fixture](images/cinder-marshal.jpg)

The [shoulder fixture](../tests/art/shoulder.ts) recreates a four-player lock on the Cinder Marshal. Before the camera change, a seven-centimetre gap put the lens under the Engineer and inside the Marshal's armor. Repeated 1280 × 720 captures showed the Marshal's helmet, torso, shield and the courtyard at gaps of 7, 27 and 70 cm. Additional captures placed an ally, an enemy and a tower directly on the camera. The foreground cutaway kept the locked target visible in each case. At physical overlap the boss can still cover the hero. The simulation determines both characters' positions.

A separate set of three 1440 × 900 runs used the close formation above. The firing fixture supplied 66 synthetic contacts per volley, including 16 or 17 defeats, rotating through victims every eight ticks. The renderer applied its normal visibility and particle limits. The timing excludes event generation. Each run averaged 60 fps over 180 measured frames.

| Close formation                 | Median frame | p95 frame | p95 submission | Draws | Cached geometry |
| ------------------------------- | -----------: | --------: | -------------: | ----: | --------------: |
| Resting                         |         16.8 |      18.2 |            2.3 |   146 |        40.48 MB |
| Firing and defeats              |         16.8 |      18.2 |            2.7 |   151 |        40.50 MB |
| Firing and defeats, low effects |         16.7 |      18.0 |            2.4 |   145 |        20.37 MB |

### Walking and turning

The table above and the following two walks were measured after the enemy and headquarters art changes, before the cache and worker optimizations. Both walks covered 227 frames at 1440 × 900. The fixture moves the hero at 5.5 m/s and pans the camera at the same time. It records intervals above 22 ms or submissions above 7 ms from the third frame, including the warm-up.

- In Emberfall the p95 and p99 intervals were 17.2 and 17.3 ms. Submission times were 1.1 and 1.4 ms. No interval exceeded 22 ms.
- In the furnished headquarters the p95 and p99 intervals were 17.5 and 17.7 ms. Submission times were 5.7 and 8.0 ms. Two early intervals reached 25.8 and 42.4 ms as new meshes came into view.

A separate CPU-only replay of 460 frames moving out and back across the plaza produced 211 repeat builds with the previous three-frame eviction rule under memory pressure. The new cache retained the 250 unique batches across the traversal, eliminating repeat builds. Peak geometry storage rose from 68.3 to 94.8 MB. In the replay the frames with more than 4 ms of main-thread mesh construction fell from 31 to 13 with caching alone, then to zero when close costume construction was assigned to background work. That last count models the costs of transferring finished geometry separately from frame submission. The production worker bundle produced byte-identical vertex and index streams for a visitor, the smith and a hero in a CPU worker thread. These CPU checks exclude GPU upload, browser scheduling and movement prediction. A post-change display timing comparison is still pending.
