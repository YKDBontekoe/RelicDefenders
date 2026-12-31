# Preserve pending storm and loot rolls

The [thunderstorm](../../packages/sim/frontier/horde.ts) keeps one pending strike per siege. [Restoring a checkpoint](../../packages/sim/frontier/checkpoint.ts) shifts the original warning onto the recovered clock. A wave clear discards the danger. Recreate [private loot](../../apps/server/frontier.ts) for disconnected defenders from the Eternal profile before the clock runs. The current haul retains boss drop reservations until settlement or a loss, so a reconnect cannot duplicate a guarantee. A restored siege reads each defender once at startup.

[The recovery test](../../tests/sim.frontier-siege.test.ts) restarts 17 ticks into a 40-tick warning. [The economy test](../../tests/progress.economy.test.ts) checks that the next guarantee remembers a pending award and that losing it leaves the permanent count unchanged.
