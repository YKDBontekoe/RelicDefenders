# Mastery moves in the Open World

Weapon mastery and castle construction share G. The [keyboard](../../apps/client/play/keyboard.ts) gives placement first use of the key, and the [controller](../../apps/client/play/gamepad.ts) keeps siege decisions and dismounting available. [Weapon inputs](../../apps/client/play/controls.ts) stay off during construction, scouting and order review. The [castle scenario](../../tests/browser.castle.ts) cycles back to Grid before ordering adjacent walls.

The [siege regression](../../tests/sim.frontier-siege.test.ts) reproduced a repair continuing during a mastery attack. Mastery input now interrupts the repair and counts toward participation just like other weapon attacks. The combined build and 179 focused tests passed, including controller bindings, siege activity, weapon moves and golden traces.
