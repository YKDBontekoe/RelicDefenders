# Recognize battle tracks in the gameplay check

The [gameplay scenario](../../tests/browser.play.ts) verifies the music transition after entering Headquarters and starting a mission. Its response matcher dropped hyphenated track names, including the required `region0-battle`. The matcher now accepts hyphens in the filename and still requires a successful response from the expected audio directory.

Reproduced the missing match with the built track and its unhashed development path. Checked that both resolve to the same name, that the meadow ambience still matches and that a sound effect in another directory is excluded. No playback behavior changed.
