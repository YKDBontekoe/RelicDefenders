# Make room at each rune

A column at the Chapel of Echoes forced the camera into the hero at the Bloom stone. The [shrine layout](../../packages/content/frontier/locations.ts) now leaves room on both shoulders for the approach and turn. The same coordinates drive the scenery, collision, navigation and guide lights. Boss arenas, shrine rewards, stone positions and the order of the rite stay unchanged.

[Sun, Tide and Bloom](../../apps/client/render/world/shrineRunes.ts) use a gilded sunburst, a suspended drop and a flower. Dormant stones keep the same silhouettes. The [guide light](../../apps/client/render/world/trailLights.ts) sits above the tallest ornament.

[Camera checks](../../tests/client.frontier-shrines.test.ts) exercise all six village shrines, three stones, two shoulders, eight directions and five foot positions at 1210 × 708 and 390 × 844. Before the change 288 of 2,880 views had less than 2.1 m to the hero or obscured part of the hero. All cleared after the change. [Model checks](../../tests/art-shrine-runes.test.ts) cover both detail levels, headroom and the three distinct outlines. The route and geography tests passed too.
