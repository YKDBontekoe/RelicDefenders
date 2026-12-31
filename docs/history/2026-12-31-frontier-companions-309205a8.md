# Companion commands in the frontier

A mounted or disconnected hero could keep triggering a Mimic attack. [Companions](../../packages/sim/companions.ts) now pause partner reactions and recall deployed rangers while their owner is away or riding. Tidecaller normally follows a lane towards its gate. In the frontier it follows the direction the hero faced at the cast, so turning afterwards cannot steer the wave. The wave and carried enemies use [ground collision](../../packages/sim/navigation.ts). A core shove on open terrain pushes a foe opposite its facing.

The [companion tests](../../tests/sim.companions.test.ts) reproduced the mounted attack and the stationary wave. They now cover leaving and returning on foot, ranger recall, wave movement, damage, carrying and resistance to a second shove in a frontier arena.
