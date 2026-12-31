# Give the roads a working life

The first road out of Greenvale passes a shepherd, a dovecote and a flock. Each village has a different [trade](../../apps/client/render/world/waysideCrafts.ts) on its approach. Riders pass beehives, herbs drying under canvas, an antler sled, a charcoal kiln, fish kites or a drying rack. [Placement](../../apps/client/render/world/waysides.ts) samples the existing road curves and fixed landmarks once per district. A busy slope or a wet bank can leave a shoulder empty.

These are ambient scenes. Their people, flocks and tools grant no services or rewards and have no collision. The [renderer](../../apps/client/render/world/frontier.ts) clears them for existing castles, ruins, new claims and nearby events. It keeps generated trees clear of the work areas. Along the outer roads, [hares, foxes and herons](../../apps/client/render/world/waysideWildlife.ts) look up when riders approach. Reduced motion freezes the animals, workers and suspended goods.

The Greenvale farm view revealed a wild pine in the entrance and three trees inside the planting aisles. The [grove](../../apps/client/render/world/fieldGrove.ts) samples the canopy corners against the shared crop rows to leave room for the headland and both lanes.

The [roadside checks](../../tests/art-waysides.test.ts) exercise all six approaches, returns to evicted districts, farm access, terrain contacts, kite tethers and clearing a plot. For fixed views use `field0crossroads-stillplate`, `field0foldclose-stillplate` and `field0wayside-stillplate` through `field5wayside-stillplate` in the [field fixture](../../tests/art/field.ts). Use `field2wildlife-stillplate` for the snow hares.
