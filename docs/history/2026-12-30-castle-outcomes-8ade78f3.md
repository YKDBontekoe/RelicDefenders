# What a siege costs

[History](../../apps/client/ui/castle/management.tsx) separates destroyed investment from the repair and replacement payments made during combat. The [ten-wave battle](../../tests/sim.frontier-garrison.test.ts) checks that the value of destroyed pieces matches the change in castle value. [Loss and helper cases](../../tests/sim.frontier-siege.test.ts) check full destruction and the owner's privacy.

The [operations dashboard](../../infra/monitoring/dashboards.mjs) combines live field counts and unique, committed outcomes. The share of owners away at settlement is a limited signal of abandonment. It never removes land or changes a reward. [Castle observations](../../tests/server.castles.test.ts) test actual combat, wallet deltas, duplicate suppression and collector failure. [Browser reports](../../tests/server.telemetry.test.ts) check bounded draw counts. Regenerate and check the dashboard files with the commands in [Operations](../Operations.md).
