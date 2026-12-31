# Close the gaps between stacked wall courses

The lower crenellations left strips of daylight under a second storey. [Castle sections](../../apps/client/render/world/castleSections.ts) track finished Curtain walls and Reinforced walls at each position, height and axis within the claim. An aligned wall above gives the lower [masonry](../../apps/client/render/world/castleWalls.ts) a solid top until that upper piece moves or falls. Health updates keep each wall's transform and the exposed top keeps its battlements.

Both [stacking regressions](../../tests/art-stacked-walls.test.ts) failed with the earlier geometry. They check unfinished, offset and rotated walls, a joint across two render sections, damage, removal and the actual top face at both detail levels. These and the [tower joins](../../tests/art-tower-joins.test.ts) passed together.
