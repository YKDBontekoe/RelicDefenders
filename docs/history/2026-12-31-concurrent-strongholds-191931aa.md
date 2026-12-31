# Defend two independent castles in one world

The [simultaneous siege playthrough](../../tests/frontier.strongholds.ts) connects two Engineer accounts through [Rowan](../../tests/frontier.ally.ts). It gives the second account only a prior position in the [disposable game database](../../tests/frontier.browser-fixture.ts). Both still spend 150 gold on the core and defenses and wait for construction. The scenario keeps the battles beyond each other’s view, then checks different weather, separate rewards, simultaneous settlement, a second cash-out attempt and both histories after reconnect.

A search along one line missed a usable second location in 35 of 512 sampled worlds. Searching a grid near the district centre found a clear site in all 512 with the existing placement rules. The [runner](../../scripts/quality/integration.mjs) uses a separate local database for `npm run test:strongholds`. The simultaneous [simulation checks](../../tests/sim.frontier-battlefields.test.ts) cover one castle falling while another survives.

The live server run passed. The two owners received 27 gold and 32 gold respectively. Neither a repeated request nor reconnect changed the balances or the two recorded results.
