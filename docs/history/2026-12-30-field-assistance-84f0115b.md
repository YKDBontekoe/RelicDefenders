# Independent defenders

A [helper in another room](../../tests/frontier.ally.ts) verifies that an Open World proposal needs Rowan, then fights in the [browser owner's siege](../../tests/browser.siege.ts). The owner had 27 gold at risk. The helper earned 13 and their wallet changed only at cash-out. A [real host reopening PostgreSQL](../../tests/frontier.postgres.test.ts) restored separate loot contexts before either defender returned.

That session exposed heroes arriving on top of each other. [New arrivals](../../packages/sim/frontier/world.ts) now look for clear ground beside occupied travel points. Returning heroes keep their saved positions. If there is no clear slot, sharing an arrival point is preferable to closing it. The [multiple party check](../../tests/sim.frontier.test.ts) covers occupied landings, blocked users and remote parties.
