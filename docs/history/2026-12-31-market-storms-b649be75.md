# Keep encounters outside protected streets

The village tour showed active rifts beside the markets at Highwatch and Reedhaven. A seeded Hearthcross example put a marker inside the 32 m safety zone, where enemies cannot spawn. [Storm placement](../../packages/content/frontier/roads.ts) now tries deterministic alternatives on the same ring, clear of the market, caravan road and existing sites. The time slot, terrain, site ID and reward stay unchanged. If all positions are blocked, omit the event for that turn.

[The world](../../packages/sim/frontier/world.ts) also checks the guard exclusion zone before advertising a hostile site. The [wilderness tests](../../tests/sim.frontier-wilderness.test.ts) exercise 576 storm slots, two approaches to the same Rift Mage and a new claim just outside a camp.
