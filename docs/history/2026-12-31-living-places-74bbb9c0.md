# Living places

The ten missions and the Open World shared one generated breeze, and the six menu landscapes used short mono synthesis. Each place now has [its own recorded loop](../../apps/client/play/surroundings.ts) with distant sounds on top. Biomes, the river bank, siege weather and the Headquarters weather setting choose what plays.

The recordings are CC0 or public domain, and [places.json](../../assets/places.json) names every recordist. Packs with an unclear origin were left out, which is why the isles have no gulls. One loop per place keeps the decoded audio to about 12 MB, where fire and breeze together took 19 MB. The synthesis, its worker and the two old loops are gone. A place stays silent if its file cannot load.

In Chrome with music off, the menu rose from about -42 to -36 dB, mission preparation from -38 to -36 dB and combat from -49 to -44 dB. Headquarters stayed near -38 dB. Nobody has judged the sounds by ear or on a phone yet. The [place tests](../../tests/client.places.test.ts) cover the files, the choice of place, combat ducking and late downloads.
