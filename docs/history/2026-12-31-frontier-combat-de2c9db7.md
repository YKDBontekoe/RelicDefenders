# Frontier combat after the core and companion updates

[Castle defenses](../../packages/sim/frontier/armory.ts) retain the fitted core and bonus stats the builder supplied at placement. [Siege recovery](../../packages/sim/frontier/checkpoint.ts) keeps turret progress, hostile projectiles, attack targets, companion cooldowns and the last enemy serial. A restart recalls deployed companions and discards unresolved friendly attacks, which depend on live actors. Patrols can follow a Ranger double within their existing leash.

[Boss rolls](../../packages/sim/frontier/siege.ts) use the ordinary named core chances. A defender must earn a share of the wave. Eligible drops stay in personal spoils until cash-out, so losing a castle grants no core. The regular mission charging and sealing stations stay outside the Open World.

[Combat](../../tests/sim.frontier-combat.test.ts), [patrol](../../tests/sim.frontier-wilderness.test.ts) and [reward tests](../../tests/sim.frontier-prizes.test.ts) cover actual flight time, restart, companion transitions, helper eligibility, loss and applying the secured grant to fresh and returning collectors.
