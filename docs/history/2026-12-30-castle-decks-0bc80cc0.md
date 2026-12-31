# Firing positions and upper floors

The [mill and mine](../../apps/client/render/world/castleYards.ts) now have braced loading decks level with their rooftop colliders. The storehouse and workshop share that construction. Farms and training yards have no overhead supports. [Placement](../../apps/client/play/fieldPlacement.ts) uses the current storey instead of jumping to the top of a building when placing furniture below a ceiling. A nearby private cache shows its remaining combat lock in the existing interaction prompt.

The [three-storey chair](../../tests/client.frontier-focus.test.ts) and [unsupported field](../../tests/sim.frontier-construction.test.ts) cases failed before the change. Both now pass, along with checks of all four [deck corners](../../tests/art-frontier.test.ts) and the [ten-wave garrison](../../tests/sim.frontier-garrison.test.ts). No placed structure is lost when its support is destroyed.
