# Mission environments

The [shared layout](../packages/content/layout.ts) defines playable bounds, lane knots, portal sockets, crossings, ramps, landings and water in metres. X and Z span the floor. Y is elevation. Keep collision and movement in [the simulation](../packages/sim/move.ts) and cosmetic details in [the renderer](../apps/client/render/). For the rendering pipeline, model export and hardware requirements see [Rendering](Rendering.md).

## Terrain and travel

- [Roads](../apps/client/render/roads.ts) extend the courtyard foundation under the perimeter walls. Keep this overlap when changing the parapet profile. The playable square stays at the layout bounds.
- [Paving](../apps/client/render/paving.ts) follows the lane graph. The [material shader](../apps/client/render/shaders.ts) projects horizontal paving in world XZ and upright stone faces in XY or ZY. Neighbouring road sections share the same scale and offset. Check vertical edges and junctions in a low camera view.
- [Crossings](../apps/client/render/crossings.ts) build each bridge in local space. The walking surface is at `q.h` there and `q.y + q.h` in the arena. Preserve the open space below raised spans. A timber plank runs across the direction of travel. Use `Mat.DeckZ` for east–west spans and `Mat.DeckX` for north–south spans. Local wood elsewhere uses its own projection.
- Stair treads sample the ramp at each tread centre. The last tread meets the landing at full height. Keep the tread count and foot contact in [locomotion](../apps/client/render/locomotion.ts) in sync. End lanterns mark the crossing and stair corners with emissive panes. They share the structure's draw call and leave the dynamic light budget available for gameplay.
- Launch pads share the movement trigger's centre. Keep the 1.126 m outer plate clear of the canal and its 0.22 m coping on every seed. In Emberfall the pads sit at X ±12 m, Z −2.35 m.
- [Machinery](../apps/client/render/machinery.ts) follows the map state. In Ashen Foundry the thin blue overlay marks the active cooling side and leaves routes and range previews visible. In Frostveil Pass, each peak and inclined shard uses the square perimeter at its own bearing. Include the reach of the base and tilt when moving ridges near gateways.

![The final Emberfall bridge approach, with an unobstructed launch plate to the right](images/emberfall-crossing.jpg)

## Gates, switches and construction

[Portal gateways](../apps/client/render/portals.ts) face their outgoing lane. The arch, recessed vortex, spinning details and motes share the gate transform, including on an elevated start. Check the view from the landing as well as from below the stairs. The local positive Z direction always points down the lane.

![A portal on the upper landing with routes down the stairs and across the bridge](images/portal.jpg)

[Launch plates, levers and caches](../apps/client/render/devices.ts) use the layout positions and replicated map state. Keep route changes local. Grass and flowers away from the changed path should remain still when a lever switches. In [Brasswater Mill](../apps/client/render/mill.ts), the west hoist must clear the gate. Use the same channel surface for wet-floor shading and range projections so players can see a placement across the water.

[The construction preview](../apps/client/render/defense-site.ts) fits the base to the incline. Test both sides of each ramp and check that a moved tower keeps its tier, range and firing arc. [Landmark checks](../tests/art-landmarks.test.ts) cover state changes and clearances. [Defense checks](../tests/art-fortifications.test.ts) cover the surface and firing coordinates.

## Water and banks

The canal surface sits at the layout's water height. Two drifting currents break up repeated highlights. The normal quality setting adds screen-space reflections. Objects outside the view may disappear from the reflection. The low setting keeps the animated surface and skips that reflection pass.

[Bank details](../apps/client/render/banks.ts) use a deterministic seed per region, water body, edge and block. In local space positive Z points into the water. Continuous coping runs under the bridge. Leave room around approaches for feet, range previews and sightlines. Keep details in the existing canal batch and use `s.detail` to trim small parts.

| Region                                         | Shoreline cues                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------- |
| Emberfall Keep, Verdant Ruins, Galehook Isles  | Reeds, rocks and notched lily pads with gold, pink or pale blue blooms      |
| Brasswater Mill, Crown of Chains               | Brass mooring rings and iron fittings                                       |
| Lantern Quarry, Hollow Observatory, Rift Nexus | Mineral outcrops in the regional palette and brass rings at the observatory |
| Frostveil Pass                                 | Thin floes with blue fractures and uneven ice shards                        |
| Ashen Foundry                                  | Slotted heated vents beside the dark sluice                                 |

## Reproduce a visual check

Run these commands from the repository root with Node 24 and installed Chrome. The local art viewer uses port 5308 and writes to `.artifacts/art/`. Run one capture process at a time. Close it before reusing the port. The viewer renders a fixture and does not connect to a player room.

```sh
node --import tsx --test tests/art-environment.test.ts tests/art-assets.test.ts tests/lanes.test.ts tests/paths.test.ts
ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena0ground arena0stairs arena0stairsmid arena0upper arena0bridge arena0bridgemid arena0water
ART_SIZE=1440x900 node --import tsx tests/art/capture.ts arena1bridge arena2bridge arena3bridge arena4bridge arena4bridgelow arena5bridge arena6bridge arena7bridge arena8bridge arena9bridge top5 top5alt
ART_JPEG=1 node --import tsx tests/art/capture.ts arena0gatewayitem1still arena0devicestill arena0deviceleverflankthrow arena0devicestashstill build2millwidealtstill
ART_SIZE=2560x1080 node --import tsx tests/art/capture.ts build0bridge build0stairs top0 top9
```

In the [viewer](../tests/art/preview.ts), `bridge` starts south of the last crossing. On an east–west span this gives a side view from the water. Check both ends of those decks in a running local mission as well. Walk the stairs both ways and place a tower preview near each landing. Check portal silhouettes, shadows on water, tread edges, visible paving under coolant and the wall base at grazing angles. Compare high and low detail.

Run `npm run assets` when refreshing exported geometry and its provenance. Follow [Code quality](CodeQuality.md) for the full check, build and browser suites. Compare matched `npm run bench:browser` runs before making performance claims.
