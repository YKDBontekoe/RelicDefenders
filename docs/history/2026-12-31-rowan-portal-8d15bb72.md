# Rowan and Vaelor in the Portal Chamber

[Rowan now stands beside Vaelor](../../packages/content/layout.ts) under the same roof, on the side clear of the launch pad. The two residents keep their own IDs, arrivals and dialogue. The [compass banner](../../apps/client/render/world/fortress.ts), light and rug follow Rowan. The [prisms](../../apps/client/render/world/workdays.ts) sit farther back so the new station has room.

The [walk-up test](../../tests/sim.fortress.test.ts) reproduced Vaelor answering when the visitor stood closer to Rowan. The [server](../../packages/sim/interactions.ts) now selects the nearest visible steward and keeps catalog order on a tie. Both approaches passed along with the [doorway and decoration checks](../../tests/lanes.test.ts), road lookup and footing tests. The asset export updated source provenance, including previously merged mastery rendering, without changing the model binaries.
