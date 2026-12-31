# Mounted footfalls

The local [movement sounds](../../apps/client/play/movementSound.ts) used a human stride while the hero rode. The mounted pose and the sound predictor now each advance the same [four-hoof gait](../../apps/client/render/actors/mountStride.ts). The mount keeps its existing animation. Two simultaneous contacts share one sound, and the landing cue takes priority after a jump. Nearby players still use replicated motion.

The [riding test](../../tests/art-riding.test.ts) reproduced the mismatch and now compares fresh hoofprints and predicted sounds frame by frame through two speeds. The [movement tests](../../tests/client.movementsound.test.ts) exercise a Wetlands crossing, a jump, a stop and a dismount. The [surface tests](../../tests/client.frontier-steps.test.ts) distinguish timber crossings from water below.
