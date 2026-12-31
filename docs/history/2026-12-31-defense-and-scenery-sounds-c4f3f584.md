# Defense and scenery sounds

After the [recorded combat sounds](2026-12-31-recorded-effects-c5173156.md), the 24 defenses still shared a rifle shot, a blade and a few spell cues, and Soul lantern and Poison vent were silent. Each defense now has [its own recording](../../scripts/sceneRecipes.ts), chosen from the defense that the server already names on the effect. The other 37 general cues, from footsteps in water to gates, loot, warnings and village work, moved from synthesis to recordings too.

A crowded base would turn separate sounds into noise, so [DefenseSound](../../apps/client/play/defenseSound.ts) plays the loudest of each kind, three kinds per update at most. In a rendered six-second fight with eight defenses the level rose 0.3 dB. The cues were measured against the synthesis and set about 2 dB above it, and danger cues slightly higher. Defenses that pulse all the time were turned down by hand.

The download grew from 1.87 to 3.02 MB in 320 files. Defenses stay compressed until first used, like casts. The landscapes on the menu are still synthesized. Nobody has judged these sounds by ear in a live battle. The [recording tests](../../tests/client.recorded.test.ts) cover the choice of sound, the limits and the files.
