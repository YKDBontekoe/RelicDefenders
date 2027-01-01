# Wildlife on the battlefields

Missions had no animals apart from the gulls that circle Galehook Isles. [Herds](../../apps/client/render/world/wildHerds.ts) now give the ten outdoor maps birds, deer, hares or foxes that scatter from shots, leave as a wave starts and return when it is over.

They exist only on the client and read the snapshot, so the server, the protocol and the balance are unchanged. Each client simulates its own copy from the mission seed. Party members can therefore see small differences after a scare, which was preferred over new network traffic. Every animal is gone during a wave. That keeps hordes of up to 400 enemies readable and leaves the instance buffer to them. It also means nobody can mistake a deer for an enemy.

Runners follow a [grid](../../apps/client/render/world/wildGround.ts) built from the shared layout and dissolve near a quiet edge, because the field has no exit to run through. The hare and fox reuse the Open World models. The wingbeat is the recorded Headquarters cue, so there is no new audio.

Measured in Node 24 on a Xeon container without a GPU: a mission starts with at most 105 joints and 7,328 triangles of animals in the sampled Emberfall scene, or 40 and 2,672 with Reduced effects. Their update and poses take about 0.04 ms a frame while they are present and about 0.001 ms during a wave with 400 enemies. A single frame can take up to about 5 ms when a herd looks for a way out or a new home. No phone or physical GPU was measured, and the wingbeat was not listened to in context. The [wildlife tests](../../tests/art-wildlife.test.ts) cover all ten maps.
