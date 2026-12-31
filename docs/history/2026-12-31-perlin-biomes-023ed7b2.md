# Biomes follow the landscape

The [climate field](../../packages/content/frontier/biomeField.ts) uses seeded Perlin gradients to vary warmth, moisture and exposure. Three wavelengths bend the coordinates before sampling, so forest edges and mountain ranges can cross several roads. Loading a new square never advances a shared random stream.

The first nine destinations still cover all six regions. The crossroads, orchard, glade and local basins have small protected areas. Farther away, the climate at each market determines the nearby village and its two quest stops. Landform and colour can blend across a boundary while the strongest weight gives the location a single identity for play.

The [biome checks](../../tests/sim.frontier-biomes.test.ts) cover signed gradients, starting and remote destinations, crossings well inside the old district boundaries and continuity near both world limits. The local terrain survey also sampled distant ranges and traced the seam west of the first glade, where a falloff had extended into the next road district.
