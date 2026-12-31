# Exhibit secured boss trophies

[Castle pedestals](../../packages/sim/frontier/services.ts) use the same realm discovery as the Trophy Hall. A selection stores only a catalog ID. Reuse the [brass casts](../../apps/client/render/world/decorations.ts) and check the unlock again during a rebuild. A blueprint remembers both trophy and equipment choices. Even after losing the castle, the owner pays the complete cost of a new display.

The [facility tests](../../tests/sim.frontier-services.test.ts) exercise a remote request, an invented order, another realm's collection, public presentation and a rebuild. The [Engineer test](../../tests/sim.frontier-returns.test.ts) wins, secures the first boss and exhibits it. The [group receipt test](../../tests/frontier.postgres.test.ts) disconnects the helper and removes the owner's seat under the payment lock, races a duplicate and checks both balances on return.
