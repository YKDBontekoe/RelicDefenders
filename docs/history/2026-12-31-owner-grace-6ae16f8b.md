# Show helpers both clocks

[The old helper text](../../apps/client/ui/castle/combat.tsx) mixed a start time and a reconnect prompt. The [shared label](../../apps/client/play/siegeChart.ts) now distinguishes the owner’s remaining grace from preparation time. The ordinary countdown returns as soon as the owner does or the grace period ends. The extra words only appear during a pause.

[Helper checks](../../tests/client.frontier-scouting.test.ts) exercise a spectating owner, the last grace tick, a reconnect and an expired grace. The [restart test](../../tests/sim.frontier-siege.test.ts) verifies the clocks run in that order. The underlying siege rules and rewards are unchanged.

The [late arrival playthrough](../../tests/browser.respite.ts) passed on Chrome with software WebGPU. A guest joined between waves, saw 90 seconds of preparation stay frozen during the owner’s absence and saw the countdown resume. The owner banked 27 gold. The helper received zero for the earlier wave.
