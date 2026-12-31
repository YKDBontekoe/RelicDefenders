# Castle and horde simulations

[Settlement collision](../../packages/sim/frontier/settlements.ts) retains untouched pieces. The [breach field](../../packages/sim/frontier/breach.ts) updates broken paths and [nearby defenders](../../packages/sim/frontier/publicBattle.ts) share public combat samples without sharing any private rewards. Retained pieces require explicit invalidation when a gate moves, a worker finishes or the castle falls. The [stress checks](../../tests/sim.frontier-stress.test.ts) cover these transitions, streaming and repeated losses.

[Local measurements](../Frontier.md) record the scope and revisions. The [battle fixture](../../tests/frontier.load.ts) increases core health so an early loss cannot shorten the run. Its local samples cannot predict public capacity.
