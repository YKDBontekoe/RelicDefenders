# Rebuild a replaced foundation before its wall

A wall survives the loss of its foundation. Replacing the foundation saves it after the wall, so replaying the purchase order rejected a complete design. The [placement rules](../../packages/content/frontier/placement.ts) now revisit deferred pieces as long as another piece has found support. A floating group can never support itself.

The [lost castle preview](../../apps/client/play/fieldPlans.ts) and [construction transaction](../../packages/sim/frontier/construction.ts) use the same order. Ordinary orders still follow the player's sequence. The [recovery tests](../../tests/client.frontier-rebuild.test.ts) exercise a loss and reclaim after replacing the foundation, check the exact price and job order, and reject two unsupported floors without charging the owner.
