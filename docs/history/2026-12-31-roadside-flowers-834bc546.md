# Wildflowers along the village roads

The [terrain pass](../../apps/client/render/world/fieldSurface.ts) now shades the soil under broad groups of plants. A second set of seeded planting positions fills the open spaces between the original rocks and reeds. Sampling in world coordinates carries colour and growth across terrain squares. The existing triangles still determine the ground height.

The [plant meshes](../../apps/client/render/world/fieldFlora.ts) give each region its own foreground, from poppies and oats in Greenvale to folded fronds in Oldwood and irises on Wetlands banks. The leaf material supplies wind. The terrain cache drops plants around stationary finds, roadside work areas and ground-level buildings. Moving events leave the planting alone.

The [flower tests](../../tests/art-wildflowers.test.ts) compare the six palettes and silhouettes, trace the road margin, clear and restore a coffer and work area, and compare both sides of a negative-coordinate terrain join. The [courtyard test](../../tests/art-courtyard-ground.test.ts) checks that a rug still clears plants through a seam.
