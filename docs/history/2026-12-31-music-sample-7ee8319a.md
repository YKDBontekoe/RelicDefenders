# Composed layered music

The old themes stayed almost level through a mission. Every region now has a calm, a battle and a peak layer written on one harmony, with its own key and tempo. Bosses have separate music and missions end with a short victory or defeat piece. [The score tools](../../scripts/score/) play the written notes with CC0 orchestra recordings, so a theme can be changed and rendered again. [soundtrack.ts](../../apps/client/play/soundtrack.ts) rates the fight, adds layers on the next half bar and lets them leave slowly.

The trade-off is size. Three region layers hold about 60 MB of decoded audio at the peak of a fight, up from about 30 MB, and a region downloads about 2.6 MB instead of 2 MB. The music was measured for loudness, spectrum, harmony and timing. The [audio tests](../../tests/client.audio.test.ts) compare the client clock with the score and cover the reactions.
