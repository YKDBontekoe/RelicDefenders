# Aim the flanks at the approaches

Two new ballistas placed by looking into the core both faced north while an attack came from the south. The east and west camera positions exposed a second problem. With the arrivals strip blocking one side, both previews snapped to the same horizontal position.

[Flank placement](../../apps/client/play/fieldPlacement.ts) looks farther along each side for clear ground. It faces directional weapons down an announced approach using the same bearings as the horn before a siege and the server report during a break. [Manual rotation](../../apps/client/play/frontier.ts) takes over from the [displayed angle](../../apps/client/ui/castle/build.tsx). Installed pieces keep the purchased orientation. Scouts still cannot predict every attacker, so a defender can get more coverage by fighting in the courtyard.

[The regressions](../../tests/client.frontier-flanks.test.ts) exercise all eight camera positions against eight approach orientations, a manual turn through zero and a neighbouring battle. Each fresh class can pay for two defenses and cash out the first normal wave using its starter weapon. The [browser visit](../../tests/browser.castle.ts) checks two ballista previews, a turn, cancellation and the wallet after buying two walls.

The [Huntress playthrough](../../tests/browser.castle.ts) passed on Chrome with software WebGPU. The two ballistas faced opposite approaches. J moved the second preview another 15 degrees. Canceling and buying only two walls left the expected 276 gold after a return through Rowan.
