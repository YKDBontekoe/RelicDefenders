# Keep existing worlds on their original terrain

The [world store](../../packages/db/frontier.ts) writes version 2 only when creating the world row. [Terrain keys](../../packages/content/frontier/land.ts) distinguish the original district generator from the climate generator, even with identical seeds. The selector stays above the 32 random bits and never reaches the database or public snapshots. Both [server simulation](../../packages/sim/frontier/world.ts) and [browser prediction](../../apps/client/play/prediction.ts) reconstruct it from the saved version.

[Generation checks](../../tests/sim.frontier-generations.test.ts) replay heights, a ford, a market and buried seals recorded from version 1. They switch the same seed between both versions, round-trip a public delta and compare browser and server floors. The [database checks](../../tests/frontier.postgres.test.ts) reopen an existing world and race creation of a fresh one.
