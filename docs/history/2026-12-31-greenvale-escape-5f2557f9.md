# Keep the Greenvale road open

The arrival strip at the sign prevents construction directly on top of a traveler. A complete wall could still surround the strip, leaving a new visitor without an exit or any other unlocked destination.

The [server landing check](../../packages/sim/frontier/crossroads.ts) keeps arrivals by the sign when a walkable route leads to the public road. Otherwise it traces the actual market lane from the protected village approach and chooses clear ground on the outside of the walls. This also applies to a return trip after construction. Existing castles, travel costs, cooldowns and discoveries stay intact.

The [crossroads tests](../../tests/sim.frontier-crossroads.test.ts) build a two-storey enclosure around the sign, send another party through Greenvale, then open the gate. They also check a bridge and a wall with a walkable detour.
