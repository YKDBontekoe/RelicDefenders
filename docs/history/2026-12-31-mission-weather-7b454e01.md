# Weather that changes during a mission

Every region had one constant shower of particles. A [forecast](../../apps/client/render/world/stormFront.ts) from the seed, the wave and the boss now builds a storm towards the finale. Sight and [sound](../../apps/client/play/sound.ts) read the same forecast and the same lightning, so the server sends nothing new and a party shares the weather. Fog stays as authored and the light floor of the battle sky holds.

One instance carries sixteen drops, and the storm replaces up to 70% of the region's drifting particles. A full storm therefore submits fewer instances than calm weather. The new effects cast no shadows. The wet ground is a few instructions in the shared scene shader without a texture sample, behind a uniform test and only on terrain. The trade-off is that this part of the cost falls in the big fights at the end.

At 480 × 270 on SwiftShader with 40 enemies, five frames each, the median scene pass took 2,215 ms in a full storm against 2,187 ms before, and 2,208 against 2,137 ms on the first wave. Frames of one run differ by up to 12%, so this shows no large cost and cannot show a small one. No GPU or phone was measured. The [storm tests](../../tests/art-storm.test.ts) cover the forecast, spacing of flashes, drying, draw counts and settings.
