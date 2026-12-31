# Mounts on a bend

The [horse and rider](../../apps/client/render/actors/riding.ts) lean into the short turn through the heading boundary and ease the legs in and out of a jump. Draw [hoofprints](../../apps/client/render/actors/hoofprints.ts) only where the actual foot plants on terrain. A shallow ford uses a ripple on its water surface. Only nearby mounts leave marks. Keep sixteen at most, drop them on dismount and suppress the extra motion with reduced motion. None of these poses write to movement or race times.

The [animation tests](../../tests/art-riding.test.ts) exercise turning, animation endpoints, jumping, shallow water, expiry and player immutability. The [Thornmere browser run](../../tests/browser.circuit.ts) takes the first gate, dismounts and checks that the trial grants no credit. The [build preview test](../../tests/art-frontier.test.ts) also checks uphill ramp markings and the origin of a suspended launcher.
