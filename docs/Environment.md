# Mission environments

The [shared layout](../packages/content/layout.ts) defines playable bounds, lane knots, portal sockets, crossings, ramps, landings and water in metres. X and Z span the floor. Y is elevation. Keep collision and movement in [the simulation](../packages/sim/move.ts) and cosmetic details in [the renderer](../apps/client/render/). For the rendering pipeline, model export and hardware requirements see [Rendering](Rendering.md).

## The ten outdoor battlefields

Use **Play → World map → Scout map** to trace any of the 55 gate routes before a run. The world view shows the starting formation. Each preview uses the same [opening switch state](../packages/content/layout.ts) as combat. Activate **Preview switches** to inspect another formation without changing the saved mission. The [handbook](Players.md#choosing-a-mission) explains Campaign access.

![The streets and new western approaches as seen from an Emberfall outpost](images/emberfall-outpost.jpg)

| Region             | Span (m) | Walkable cells, before → now | Mean lane (m), before → now | Gates / stones | Highest gate (m) | Alternate approaches                                                              |
| ------------------ | -------: | ---------------------------: | --------------------------: | -------------: | ---------------: | --------------------------------------------------------------------------------- |
| Emberfall Keep     |       96 |                1,517 → 3,660 |                     44 → 84 |          3 / 1 |              9.5 | A market behind the inner keep, a lookout, a canal crossing and a portcullis.     |
| Verdant Ruins      |       98 |                1,318 → 2,992 |                     47 → 83 |          3 / 1 |             4.25 | An orchard route between two groves and a high road past the shrine.              |
| Brasswater Mill    |      110 |                2,405 → 4,821 |                     55 → 91 |          4 / 1 |              8.6 | A covered loading quay and raised warehouses along a working mill channel.        |
| Lantern Quarry     |      114 |                2,016 → 4,489 |                     51 → 90 |          4 / 2 |              6.5 | An underground excavation, cut rock shelves and a track switch under the vault.   |
| Frostveil Pass     |      120 |                1,983 → 4,807 |                     50 → 89 |          5 / 2 |               12 | Ice ridges, a high saddle connecting the gates and an eastern traverse.           |
| Ashen Foundry      |      126 |                2,691 → 6,002 |                     44 → 85 |          5 / 2 |             9.75 | A boiler bank and an inspection gallery over the western works.                   |
| Galehook Isles     |      130 |                2,330 → 5,890 |                     55 → 92 |          6 / 2 |             11.5 | A high crossing over the inlet and a lower beach around the lighthouse.           |
| Hollow Observatory |      136 |                3,626 → 8,074 |                     39 → 79 |          7 / 3 |             10.8 | Three connected northern galleries and a southern descent to the flooded gate.    |
| Crown of Chains    |      150 |                3,928 → 9,569 |                     42 → 85 |          8 / 3 |              9.7 | Upper crossways, a lower switch and two counterweighted lifts.                    |
| Rift Nexus         |      160 |               5,054 → 12,598 |                     40 → 82 |         10 / 4 |               12 | Five high crossings between portal islands, return ramps and two linked consoles. |

The span is the width of the bounding frame. The area comparison counts unblocked one-metre navigation cells at their centres on seed 714 in the opening state. It excludes holes and obstacles and counts a stacked position once. The previous figures describe the inner districts before the outer lanes were built. Lane length is the mean distance along the three-dimensional gate-to-stone paths, rounded to the nearest metre. These measurements do not count decorative mountains or ocean as playable area. See [the expansion tests](../tests/outskirts.test.ts).

![Frostveil Pass looking across the open saddle at the high gates](images/frostveil-saddle.jpg)

## Indoor siege

Each [interior](../packages/content/indoor.ts) has its own enclosure, gates, secrets, switch, approach geometry and pack formations. Open **Play → World map → Indoor siege** for a roofless [Scout](../apps/client/render/world/scout.ts) view and use **Trace gate** to follow any of the fourteen routes. In the mission, the roof and the crypt gallery block normal sightlines. Overhead targeting ignores the surfaces removed by the cutaway.

| Site              | Floor     | Ceiling | Gates / stones | Attack pattern                                                                                                 |
| ----------------- | --------- | ------: | -------------: | -------------------------------------------------------------------------------------------------------------- |
| Crown Hall        | 28 × 40 m |    14 m |          3 / 1 | Columns descend the stairs between flanking pushes. The west lane can turn into the centre early.              |
| Briar Cloister    | 34 × 34 m |    13 m |          3 / 1 | The north gate feeds one of two stairways around the tree. The side gates can send a split pack.               |
| Tidewheel Cistern | 38 × 30 m |    11 m |          4 / 1 | A circuit of the island precedes attacks from opposite banks. The wheel switch controls cooling and lightning. |
| Prism Crypt       | 32 × 42 m |    15 m |          4 / 2 | Crossed lanes share targets with straight ones. The ore cart travels along one of the two outer tracks.        |

[Indoor traversal tests](../tests/indoor.test.ts) exercise both travel directions and both switch states, including mid-wave rerouting and reinforcement packs. [Complete runs](../tests/sim.runs.test.ts) cover wave four, the regional boss and private rewards.

## Headquarters castle

The [castle](../packages/content/castle.ts) extends north from the Armory. The enlarged bounding square includes empty corners. Use `inField` and `floorSections` for the actual courtyard, passage and hall. The old rear wall opens onto an aisle. Two signed grades ascend from the throne end to the gallery, which connects to the Armory roof. Keep the floor under the balcony usable for both travel directions. [Headquarters tests](../tests/sim.fortress.test.ts) walk the full route.

Approach the throne to see **Plan an indoor siege**. The simulation tests range and line of sight to the seat's front edge and sends the prompt privately. Interacting opens the usual mission picker with Crown Hall selected. Pressing Back returns to the hall. Starting a mission follows the existing party vote. The [controller test](../tests/browser.controller.ts) exercises remapped controls and the [mobile test](../tests/browser.mobile.ts) checks that the original tap cannot also submit the proposal.

## The sky follows the battle

[Battle sky](../apps/client/render/world/battleSky.ts) repaints the region's light as a mission unfolds. It reads the same [battle heat](../apps/client/render/world/battleHeat.ts) as the music. Later waves, large crowds and an objective in danger bring darker, heavier clouds. Preparation between waves clears most of it. Each of the ten bosses has its own colors, which deepen with its phases. The sun breaks through after a victory, and a defeat leaves the sky red. Headquarters keeps its chosen light. In the Open World only a siege that is under way changes the sky, on top of its weather.

Colors, clouds and stars change. Fog distance and density stay as authored because they decide how far a player can see, and the sun keeps its direction so shadows do not swing. At least 76% of the region's daylight always reaches the ground. Every quality setting shows the same sky. Changes ease in over a few seconds, also with Reduced motion, and an arrival starts on the right sky. The [sky tests](../tests/art-battle-sky.test.ts) check all regions, bosses and outcomes.

To compare stills, run `DEBUG_WEBGPU=swiftshader VFX_SINGLE=1 ART_SIZE=640x360 node --import tsx tests/art/spell-capture.ts sky-map0-low-foes40-calm@-6 sky-map0-low-foes40-boss2-wave5@-6`. The [scene key](../tests/art/skies.ts) chooses the region, wave, crowd, boss phase and outcome. `calm` shows the same crowd under the region's own light.

## Weather that changes during a mission

[Storm front](../apps/client/render/world/stormFront.ts) forecasts the weather from the mission seed, the wave and the boss. The first wave shows the region in its own light. Later waves bring rain, snow, dust, ash or showers of light by region, with some clearer waves in between, and the last wave or a boss brings the full storm. It clears when the mission ends. The forecast reads only the snapshot, so a party shares the same storm. Indoor sieges and Headquarters are left out. In the Open World a siege with a storm gets the wet ground, wind and lightning.

[The scene](../apps/client/render/world/stormScene.ts) eases the front in, darkens the clouds and bends leaves and grass. Rain wets level ground within seconds and leaves puddles that dry slowly. The light floor of the battle sky still applies and fog does not thicken. Range previews and warnings are drawn over the wet ground. One draw carries sixteen drops, and the storm replaces most of the region's drifting particles, so a full storm submits fewer particles than calm weather. **Reduced effects** draws about a third of them.

Lightning is one soft pulse, always more than three seconds after the last. It follows the **Screen flash** setting and is off with **Reduced motion**, which also hides the moving showers. [Thunder](../apps/client/play/sound.ts) answers the same strike 0.8 to 2.8 seconds later. The [storm tests](../tests/art-storm.test.ts) cover the forecast, spacing, drying, draw counts and settings. Add `tick2775` to a sky still of map 0 at wave 5 to capture a bolt.

## Wildlife between the waves

[Herds](../apps/client/render/world/wildHerds.ts) give each of the ten outdoor battlefields its own birds, deer, hares or foxes. They feed during preparation. A gunshot within 30 metres, an explosion or a hero who walks up sends them away from the source. When a wave starts they look at the nearest gate and leave before the fight, so no animal is drawn or moved during a wave. About four quiet seconds after the last enemy they start to come back to new places. Indoor sieges and Headquarters are left out, and the Open World keeps its [roadside animals](../apps/client/render/world/waysideWildlife.ts).

The animals are scenery. Shots pass through them, they block nothing and nothing can target them. Each client runs its own copy from the mission seed, so party members start with the same animals but may see them move a little differently. [Wild ground](../apps/client/render/world/wildGround.ts) marks the open cells of the shared layout once per map state. Runners follow it to an edge at least 13 metres from every gate and dissolve over the last five metres. [Wildlife](../apps/client/render/world/wildlife.ts) is drawn last, so animals are the first to go if the instance buffer ever fills. **Reduced effects** keeps one group of each species. With **Reduced motion** the animals stand still and fade instead of running.

To see a flock take off, run `DEBUG_WEBGPU=swiftshader VFX_SINGLE=1 ART_SIZE=640x360 node --import tsx tests/art/spell-capture.ts wild-map1-group0-away7-shot@0,2,4,6,8,10,12,14,16,18,20,22,24,26`. The [scene key](../tests/art/wild.ts) chooses the map, group and distance. Leave out `shot` to start a wave, and add `close` to hide the hero. The [wildlife tests](../tests/art-wildlife.test.ts) check all ten maps.

## Terrain and travel

- [The inner districts](../packages/content/missions.ts) and [strongholds](../packages/content/strongholds.ts) place cores, original gatehouses, crossings and switch variants. [Outskirts](../packages/content/outskirts.ts) extend every lane through its gatehouse. [Side routes](../packages/content/districts.ts) connect ridges, add shortcuts or open a second front. Use metre-scale doors and stairways throughout.
- [The field footprint](../packages/content/footprint.ts) removes bays and ravines from the bounding frame. Use `inField` for containment, `floorSections` for Rapier and [rendered floors](../apps/client/render/world/roads.ts), and `fieldEdges` for exposed edges. Avoid creating a strip of ground where two cutouts touch. The [tactical map and heatmap](../apps/client/play/fieldDrawing.ts) clip to this same outline.
- [Terrain](../packages/content/terrain.ts) stores signed grades along either horizontal axis. Pass both world coordinates to `floorAt`. A bridge can have a route below it. Use the surface appropriate to the moving body. The camera and [Rapier hulls](../packages/sim/physics.ts) must agree on the slope, summit and four shoulders of a crag or gable. The opening layouts include 192 graded surfaces and 71 crests.
- [Paving](../apps/client/render/world/paving.ts) follows the lane graph. The [material shader](../apps/client/render/core/shaders.ts) projects horizontal paving in world XZ and upright stone faces in XY or ZY. Neighbouring road sections share the same scale and offset. Check vertical edges and junctions in a low camera view.
- [Crossings](../apps/client/render/world/crossings.ts) build each bridge in local space. The walking surface is at `q.h` there and `q.y + q.h` in the arena. Preserve the open space below raised spans. A timber plank runs across the direction of travel. Use `Mat.DeckZ` for east–west spans and `Mat.DeckX` for north–south spans. Local wood elsewhere uses its own projection.
- Stair treads sample the ramp at each tread centre. The last tread meets the landing at full height. Keep the tread count and foot contact in [locomotion](../apps/client/render/actors/locomotion.ts) in sync. End lanterns mark the crossing and stair corners with emissive panes. They share the structure's draw call and leave the dynamic light budget available for gameplay.
- Launch pads share the movement trigger's centre. Keep the 1.126 m outer plate clear of the canal and its 0.22 m coping on every seed. In Emberfall the pads sit at X ±12 m, Z −2.35 m.
- [Machinery](../apps/client/render/world/machinery.ts) follows the map state. In Ashen Foundry the thin blue overlay marks the active cooling side and leaves routes and range previews visible. Keep [distant scenery](../apps/client/render/world/vistas.ts) clear of the actual outer approaches. Include the reach of the base and tilt when moving ridges near gateways.

![The final Emberfall bridge approach, with an unobstructed launch plate to the right](images/emberfall-crossing.jpg)

## Gates, switches and construction

[Portal gateways](../apps/client/render/world/portals.ts) face their outgoing lane. The arch, recessed vortex, spinning details and motes share the gate transform, including on an elevated start. The vortex picks up the region’s roof and metal colors and fades into the same distance fog as its frame. Check the view from the landing as well as from below the stairs. The portal frame sits 1.72 m back from its spawn point. Its threshold extends beneath both piers and the lit arch leaves at least 0.4 m of clearance behind the field edge. The local positive Z direction always points down the lane.

![A portal on the upper landing with routes down the stairs and across the bridge](images/portal.jpg)

[Launch plates, levers and caches](../apps/client/render/world/devices.ts) use the layout positions and replicated map state. Keep route changes local. Seeded grass fans follow the slope at each root. The shader fades fine blade detail with distance. Grass and flowers away from the changed path should remain still when a lever switches. In [Brasswater Mill](../apps/client/render/world/mill.ts), the west hoist must clear the gate. Use the same channel surface for wet-floor shading and range projections so players can see a placement across the water.

[Shared prop boxes](../packages/content/props.ts) give heroes the same clearance during prediction and server movement. They follow defense mounts, bridge and stair lights, switches, caches and visible headquarters furnishings. Keep the space under raised crossings and between arch posts open. Enemy routes and firing rays use their existing collision rules.

[The construction preview](../apps/client/render/defenses/defense-site.ts) fits the base to the incline. Test both sides of each ramp and check that a moved tower keeps its tier, range and firing arc. [Landmark checks](../tests/art-landmarks.test.ts) cover state changes and clearances. [Defense checks](../tests/art-fortifications.test.ts) cover the surface and firing coordinates.

### Moving terrain

[Encounter changes](../packages/sim/encounters.ts) relocate grounded actors, drops and temporary summons with the altered surface, then recover the route of each active attacker. The ground beneath a jumping player can change while they are airborne. Siege weapons, placement validity and the walkable graph must agree on which routes remain open. [Transition tests](../tests/terrain-transitions.test.ts) exercise both directions of the switches, including both Nexus consoles.

The [Crown lifts](../packages/sim/lifts.ts) take one second to travel between 0.45 and 5 metres. Interact while standing on a cage or at the switch below the walkway. The two platforms move in opposite directions and carry grounded riders. The simulation refits both colliders. Prediction interpolates the shared travel step and the rider height. [The hoist model](../apps/client/render/world/hoist.ts) drives its gear train from that same travel. [Lift tests](../tests/lifts.test.ts) cover boarding, jumping off and walking onto the upper span.

![From a raised Crown lift, looking along the bridge to a portal](images/crown-lift.jpg)

## Water and banks

The canal surface sits at the layout's water height. Two drifting currents break up repeated highlights. The normal quality setting adds screen-space reflections. Objects outside the view may disappear from the reflection. The low setting keeps the animated surface and skips that reflection pass.

[Bank details](../apps/client/render/core/banks.ts) use a deterministic seed per region, water body, edge and block. In local space positive Z points into the water. Continuous coping runs under the bridge. Leave room around approaches for feet, range previews and sightlines. Keep details in the existing canal batch and use `s.detail` to trim small parts.

| Region                                         | Shoreline cues                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| Emberfall Keep, Verdant Ruins, Galehook Isles  | Reeds, rocks and notched lily pads with gold, pink or pale blue blooms      |
| Brasswater Mill, Crown of Chains               | Brass mooring rings and iron fittings                                       |
| Lantern Quarry, Hollow Observatory, Rift Nexus | Mineral outcrops in the regional palette and brass rings at the observatory |
| Frostveil Pass                                 | Thin floes with blue fractures and uneven ice shards                        |
| Ashen Foundry                                  | Slotted heated vents beside the dark sluice                                 |

## Open World

The [crossroads and roadside trades](../apps/client/render/world/waysides.ts) follow the same bends as the road. They clear space for nearby events, claims and castle previews. They are scenery. Traders and quests still use the server's interaction points. Inside a settlement, [workshops](../apps/client/render/world/villageMarket.ts) leave the path from the square to the notice board and race course open.

Use `node --import tsx tests/art/capture.ts field0crossroads-stillplate field4wayside-stillplate field3fair-stillplate field5town-stillplate` for Greenvale, the Highwatch kite stop, the smith and the Reedhaven approach. Compare standing and mounted eye heights, check that sheep clear the starting plot during placement and check the same wildlife with reduced motion. Verify the live route with `ALL_VILLAGES=1 npm run test:expedition`.

To see a large assault, use `node --import tsx tests/art/capture.ts field0keepwave45age900night-stillplate`. The [keeper fixture](../tests/art/keep.ts) starts with completed defenses, advances the battle to wave 45 and runs 900 simulation ticks before placing the camera on a wall. It exercises combat and presentation. Use `npm run test:siege` for a guest starting at wave one and `REBUILD_AFTER_LOSS=1 npm run test:siege` to lose two walls and reclaim the same site.

Check the [rune shapes](../apps/client/render/world/shrineRunes.ts) with `node --import tsx tests/art/capture.ts field0shrineawake-stillplate field0rune0-stillplate field0rune1-stillplate field0rune2-stillplate`. These staged scenes light all three stones for reference. Use `npm run test:expedition` to check the ordinary sequence in play.

The [ground cover](../apps/client/render/world/fieldSurface.ts) follows the visible building footprints. Grass and reeds clear under ground-level pieces as they go up. After a move or demolition the same plants return. A balcony high above the garden leaves the planting intact.

A saved world retains its [seed and generator version](Persistence.md). New worlds use [Perlin noise](../packages/content/frontier/biomeField.ts) to vary warmth, moisture and exposure. The [relief](../packages/content/frontier/relief.ts) blends the resulting climate weights into hillsides and banks. The six starting regions, flat crossroads and village streets stay accessible. The 48-metre loading squares and the 480-metre spacing of trade roads are independent of these boundaries.

The [ground generator](../packages/content/frontier/land.ts) samples both coordinates on a four-metre triangle grid. The [terrain renderer](../apps/client/render/world/fieldSurface.ts) samples pigment every metre along the same planes. The [settlement footprints](../packages/content/frontier/locations.ts) and terrain ray use the same heights. Cross a Wetlands channel, ride the Frostpass lake edge and approach the gatehouse from ground level to check the joins.

Inspect the [built courtyard](../tests/frontier.courtyard.ts) with `node --import tsx tests/art/capture.ts field0keepfrontseam-stillplate field0keeprearseam-stillplate field0keepsideseam-stillplate field0keepfrontseamguide-stillplate`. The two front courses meet a Defense tower. The side and rear walls meet a narrower Watchtower. The guide view replaces one upper wall with its placement preview at the same coordinates.

Use `node --import tsx tests/art/capture.ts field0town-stillplate field1glade-stillplate field2keepwave10night-stillplate field0gallery-stillplate field1circuitclear-stillplate field1street-stillplate field0porter-stillplate field1keepbreachage25-stillplate` for staged WebGPU captures of a village, secret glade, wave ten at night, trophy gallery, riding course, market road, porter and emergency repair. Compare `field5heirloom-stillplate` with `field5heirloomearned-stillplate` at Reedhaven. Use `field5millrace-stillplate` to see the waterwheel from the street and `field4streetearlylightsride-stillplate` for mounted guidance. Compare `field0keepbridgeguide-stillplate`, `field0keepbridge-stillplate` and `field0keepbridgeraised-stillplate` from the approach to the gatehouse. Use `field0honours-stillplate` for all six siege rewards and `field0honoursnear-stillplate` to inspect the brass and the Moonstone arch. For a view across a large assault, use `field0keepwatchwave35age800-stillplate` from the roof and `field0keepwave45age900night-stillplate` from the wall. These use [local scenes](../tests/art/field.ts). Use [playthroughs](Frontier.md#local-playthroughs) for real public and private state in the browser.

Use `node --import tsx tests/art/capture.ts field0find1-stillplate field0find2-stillplate field0find3-stillplate field0find4-stillplate field0find5-stillplate field0mapdesk-stillplate` for the five new treasure sites and a Cartographer’s table. Insert `opened` after the find number to show a searched chest.

## Reproduce a visual check

Run these commands from the repository root with Node 24 and installed Chrome. The local art viewer uses port 5308 and writes to `.artifacts/art/`. Run one capture process at a time. Close it before reusing the port. The viewer renders a fixture and does not connect to a player room.

```sh
node --import tsx --test tests/art-environment.test.ts tests/art-assets.test.ts tests/lanes.test.ts tests/paths.test.ts
node --import tsx --test tests/outskirts.test.ts tests/elevation.test.ts tests/lifts.test.ts tests/ridges.test.ts tests/terrain-transitions.test.ts
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0outpost0still arena3vistastill arena4outpost2still arena6vistastill arena8cage30ridestill arena9outpost9still
ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena0ground arena0stairs arena0stairsmid arena0upper arena0bridge arena0bridgemid arena0water
ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena1bridge arena2bridge arena3bridge arena4bridge arena4bridgelow arena5bridge arena6bridge arena7bridge arena8bridge arena9bridge top5 top5alt
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0gatewayitem1still arena0devicestill arena0deviceleverflankthrow arena0devicestashstill build2millwidealtstill
node --import tsx --test tests/indoor.test.ts tests/art-scenery.test.ts tests/sim.fortress.test.ts
ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena10gatehousestill arena10thronestill arena10gallerystill
ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena0indoorstill arena1indoorstill arena2indoorstill arena3indoorstill scout2indoorlane0still
ART_SIZE=2560x1080 node --import tsx tests/art/capture.ts build0bridge build0stairs top0 top9
```

In the [viewer](../tests/art/preview.ts), `bridge` starts south of the last crossing. On an east–west span this gives a side view from the water. Check both ends of those decks in a running local mission as well. Walk the stairs both ways and place a tower preview near each landing. Check portal silhouettes, shadows on water, tread edges, visible paving under coolant and the wall base at grazing angles. Compare high and low detail.

Run `npm run assets` when refreshing exported geometry and its provenance. Follow [Code quality](CodeQuality.md) for the full check, build and browser suites. Compare matched `npm run bench:browser` runs before making performance claims.
