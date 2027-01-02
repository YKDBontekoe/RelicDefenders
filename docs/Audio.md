# Audio

Relic Defenders mixes music, ambience, speech and effects in the browser. The game starts Web Audio on a key press or pointer press. Browsers accept a touch only when the finger lifts, so [sound.ts](../apps/client/play/sound.ts) also listens for that, and it resumes the audio after a phone call or a locked screen. On an iPhone, the silent switch mutes the game. To hear combat in isolation, open **Settings → Audio**, turn down **Music** and **Hero dialogue**, then visit the training targets at headquarters.

## Player controls

| Setting         | Default | What it changes                                                                                     |
| --------------- | ------- | --------------------------------------------------------------------------------------------------- |
| Mute game audio | Off     | Silences the game mix and incoming party speech.                                                    |
| Master          | 75      | Sets the overall playback level.                                                                    |
| Music           | 36      | Adjusts every theme, the battle layers and the boss, victory and defeat music.                      |
| Sound effects   | 75      | Adjusts weapons, impacts, warnings, footsteps, interface sounds and the sound of each place.        |
| Hero dialogue   | 74      | Adjusts the hero voice preview, battle calls and resident conversations.                            |
| Party voice     | 75      | Adjusts how loudly you hear other players.                                                          |
| Push to talk    | On      | Transmits while you hold **N** after enabling voice.                                                |
| Captions        | On      | Shows hero calls, nearby attack warnings and rare loot notices. Also available under **Interface**. |

The browser saves these settings on the current device. In combat, use the left mouse button or right trigger to fire, the right mouse button or left trigger for the alternate action, and **R**, **X** on Xbox or **Square** on PlayStation to reload. Hold and release primary fire to draw the bow. Hold and release alternate fire to charge a rifle burst. Use **F** to talk to a resident. See the [control list](../README.md#first-defense) for remapping and other actions.

### Party voice

Voice starts off. Press **P**, open **Party & friends → Voice** and choose **Enable microphone**. The browser asks for access. Turning off push to talk leaves the microphone open while voice is enabled. **Mute game audio** affects playback. Use **Disconnect voice** to stop sharing your microphone.

[voice.ts](../apps/client/play/voice.ts) uses the party room to exchange WebRTC connection details. Voice media travels between participants, which can expose network addresses to peers. Each incoming stream plays through a separate audio element. Volume follows Master and Party voice, stays at full relative level through 12 metres and falls to zero at 36 metres. Analysers drive the speaking indicators. Leaving the room stops the local tracks and closes the peer connections.

## Game mix

[sound.ts](../apps/client/play/sound.ts) owns the game audio context. Music, dialogue and effects have separate gain controls before the master gain and dynamics compressor. Speech and urgent warnings briefly lower the music and ordinary world effects. Urgent cues keep their own path to the effects control. Hiding the tab fades the game mix, stops speech and clears combat sources. Controls, aiming and local firing feedback continue to work with audio muted.

| Game state            | Active layers                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| Camp and headquarters | Hearth or the calm layer of the selected region.                                                           |
| Preparation           | The calm layer of the map.                                                                                 |
| Combat                | The calm layer and the battle layer. The peak layer joins in a harder fight.                               |
| Boss encounter        | Boss music replaces the region from the introduction. The fury layer enters in the second phase and grows. |
| Victory or defeat     | A short ending, then Hearth.                                                                               |

[soundtrack.ts](../apps/client/play/soundtrack.ts) selects the layers. [battleHeat](../apps/client/render/world/battleHeat.ts) rates a fight from 0 to 3. More than 13 enemies add one step, more than 35 add two, and an objective that takes damage or has less than 35% health adds one. The battle layer grows with every step and the peak layer enters at 2. `Momentum` follows a rising fight at once and drops one step after each seven calmer seconds.

Each region has a calm, a battle and a peak layer with its own key and tempo, listed in [scoreClock.ts](../apps/client/play/scoreClock.ts). A theme starts from its first bar. Later layers seek to its clock and enter on the next half bar. A change of theme fades at once. Every music file repeats 0.1 seconds of the loop on both sides, so decoder padding never opens a gap. The client decodes layers on demand and downloads the next ones early: the battle layer during preparation, the peak and boss layers during combat. A failed layer retries after 30 seconds if still needed.

[lines.ts](../apps/client/play/lines.ts) lists reviewed recordings. Hero calls cover wave start, objective danger, revival, boss introduction, victory and defeat. A new line supersedes the old one, including a pending download. The [resident conversation](../apps/client/ui/residents.tsx) starts with the greeting, switches to the selected reply and stops speech on exit. The text remains available if a clip fails to load. Vesper has eight greetings and two replies. Rowan’s greeting and two replies use the same dialogue controls. One greeting is selected per conversation, using the same index for speech and text. The seal, crack and outcome cues use the effects mixer. Skipping and reduced motion play the outcome without waiting for intermediate stages.

[audioEffects.ts](../apps/client/play/audioEffects.ts) plays general effects from recordings, synthesizes one that has not arrived, pans sources relative to the listener and adds a stereo echo of open air, stronger inside headquarters. Footfalls follow distance and ground material. [movementSound.ts](../apps/client/play/movementSound.ts) plays the player's own steps, jumps, landings, slides and dodges from the predicted hero on the frame it is drawn. Teammates use the replicated effects, so `soundFor` leaves out the listener's own copies. [courtyardSound.ts](../apps/client/play/courtyardSound.ts) places hammer strikes, ripples, wingbeats, applause and footsteps at their sources. Conversations and reduced motion suppress those courtyard events.

In the Open World, your mount’s [stride](../apps/client/render/actors/mountStride.ts) sets the rhythm of hoofbeats. A pair of hooves touching down together makes one sound. Listen for a splash when riding into a Wetlands ford and the sound of boards when crossing a wooden bridge above it. The [riding test](../tests/art-riding.test.ts) compares the timing of local cues with visible prints. The [entrance cues](../apps/client/play/terrainSound.ts) play the nearest moving door, gate or winch. Approaching a gate that is already open stays quiet. The [surface test](../tests/client.frontier-steps.test.ts) covers both heights and the entrance changes.

### Moving terrain

[Terrain cues](../apps/client/play/terrainSound.ts) compare confirmed changes to play nearby machinery, rock, ice and water sounds. The gate winch, chain and lift latch follow separate stages. A new scene or a discontinuity resets the baseline so joining a room does not replay earlier changes. These sounds use [the effects bank](../apps/client/play/audioEffects.ts) and the existing effects controls. Check the lever from both banks and test a reconnect near an operating lift. [Terrain feedback tests](../tests/terrain-feedback.test.ts) cover cue selection and replay suppression.

### Village markets

[Village sounds](../apps/client/play/villageSound.ts) follow the [workbenches](../apps/client/render/world/villageBench.ts) in the Open World. Move from the lotus bowls to the mill wheel to hear the paddles take over. Each market plays a brief sound every four to nine seconds while you stand nearby. These original synthesized effects share the **Sound effects** control. Nearby battles, a moving gate and reduced motion take precedence. Check [the village sound tests](../tests/client.village-sound.test.ts) for distance, panning and quiet arrivals.

## From trigger to impact

1. [controls.ts](../apps/client/play/controls.ts) submits an input with a sequence number. [trigger.ts](../apps/client/play/trigger.ts) replays pending commands against a temporary copy of the confirmed weapon state. Cooldown, reload, ammunition and draw time determine when a shot occurs. Drawing a bow, raising a shield and signalling a remote grenade each have a separate cue.
2. One local discharge starts its sound, reticle recoil and weapon animation. The server reports the latest discharge in `Player.lastShot`. The client matches the sequence, weapon and mode, allowing a small timing difference for held input. A matched shot plays once. New remote discharges use distance and stereo position.
3. [impact.ts](../packages/content/impact.ts) decodes contact details supplied by the simulation. [combatMix.ts](../apps/client/play/combatMix.ts) selects flesh, wood, armour or shield sounds, then adds accents for weak points, critical hits, interrupts and breaks. A confirmed death gets a separate fall or boss collapse. A miss produces no damage cue.
4. Per snapshot, the mixer selects one personal hit, one nearby world hit, one death, one cast and one explosion. This keeps pellets and chains from stacking dozens of copies. Personal weapon and spell hits remain audible at range. Pet, tower and allied impacts stay spatial. The listener tracks effect IDs and establishes a fresh baseline on rejoin.

[recordedBank.ts](../apps/client/play/recordedBank.ts) downloads 353 layered recordings after the first key press or pointer press, six at a time. Weapons, contacts and general cues decode as they arrive. The 30 ability casts and the reports of the 24 defenses stay compressed until first used. Repeated sounds rotate through their takes. If a sound is needed before its file arrives, the game synthesizes the older generated version. If a file fails to download, [weaponBank.worker.ts](../apps/client/play/weaponBank.worker.ts) prepares all 52 generated effects in the background. [defenseSound.ts](../apps/client/play/defenseSound.ts) plays each defense from where it stands. It keeps the loudest of each kind, at most three kinds per update, and rests a kind for four ticks. [weaponAudio.ts](../apps/client/play/weaponAudio.ts) varies pitch slightly and schedules each source with gain, stereo pan and a room send. New distant sounds stop entering the mix at seven active combat sources, textures at 14, contacts at 20 and trigger sounds at 24. General effects have a separate budget.

## Menu sounds

[menuSound.ts](../apps/client/play/menuSound.ts) chooses a sound for each step in the menus.

| What you do                                                          | What you hear               |
| -------------------------------------------------------------------- | --------------------------- |
| Open another screen                                                  | A page turning              |
| Go back, close or cancel                                             | A book put down softly      |
| Switch a tab, a choice, a list or a checkbox                         | A small wooden tick         |
| Equip gear, a skill, a companion or a loadout                        | Leather, then a buckle      |
| Take something off or put it in the vault                            | Cloth and leather           |
| Fit a rune or a defense core                                         | A click and a ring of glass |
| Favorite, lock, pin or track                                         | A small latch               |
| Save a name, deck, look, rule or loadout                             | A heavy book closing        |
| Buy, sell, bid or list                                               | Coins                       |
| Claim a challenge                                                    | Coins and two rising bells  |
| Upgrade or reforge gear, craft a rune, reroll a core, restore a room | Two strikes on metal        |
| Learn skills, fuse, hatch, evolve, enchant or ascend, or open a core | Three rising bells          |
| Salvage gear, extract a power or break cores                         | Metal giving way            |
| Do something the game refuses                                        | Two dull knocks             |
| Press any other button                                               | The ordinary click          |

A press sounds at once. The sound of a change waits until the server accepts it, so a failed purchase never sounds like a successful one. Vesper's seals, prestige and mission events keep their own sounds. Add a `data-sound` attribute of `back` or `select` to a button whose role cannot be read from its markup. A new profile action needs an entry in `menuSound.ts` or the type check fails.

## Places

Every place has a sound of its own. [surroundings.ts](../apps/client/play/surroundings.ts) chooses it and [atmosphere.ts](../apps/client/play/atmosphere.ts) plays it into the effects bus.

| Where you are  | What you hear                                                                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Title and camp | One of six landscapes: meadow birds, a burning citadel, frozen wind, crickets and owls, the rift, or distant cannon.                                                                      |
| Headquarters   | Birds, the canal and a fire. The **Weather** setting changes this to rain, cold wind or a night with crickets.                                                                            |
| Missions       | A different loop for each of the ten regions. Brasswater Mill adds rain.                                                                                                                  |
| The Open World | The loop of the biome around you. The river gets louder within 24 metres of water in the Wetlands. A siege in a storm or at night brings its weather to everyone who can see it overhead. |

A place is a 30-second stereo loop, plus short distant sounds such as an owl, a drip or a chain. These play after a random pause, with a random take, pitch, level and side, so the loop does not feel like one. During a fight the loop drops to 40 percent and the distant sounds stop, which keeps warnings clear. Rain joins the loop as a [mission storm](Environment.md#weather-that-changes-during-a-mission) builds, and thunder follows its lightning during a fight too.

Only the current place is downloaded, about 360 KB, and its loop takes about 12 MB once decoded. Moving fades the old loop out while the new one fades in over about two seconds. A failed download retries after 30 seconds. Mute, zero master or effects volume and a hidden page release everything. Each file holds 0.1 seconds more than the loop on either side, so browsers that keep MP3 padding still repeat without a gap.

Touching the landmark in a menu landscape plays the cue listed in `landmarkCues`, such as the bronze bell in the Kingdom.

## Sources and exports

| Material                                 | Source record                                                                                                                                                                                                                  | Published files                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Music, 35 layers                         | Composed in [scripts/score](../scripts/score) and played with VSCO 2 Community Edition. [orchestra.json](../assets/orchestra.json) records the CC0 pack and a digest of every recording used.                                  | [public/audio](../apps/client/public/audio)                 |
| 24 hero calls and 49 resident lines      | [voices.json](../assets/voices.json) records speakers, text and cue boundaries for the original dry Sound recordings.                                                                                                          | [public/voices](../apps/client/public/voices)               |
| Weapons, contacts, casts, defenses, cues | [effects.json](../assets/effects.json) lists each CC0 pack, its author and page, and a digest of every source file used.                                                                                                       | [public/audio/effects](../apps/client/public/audio/effects) |
| Loops and distant sounds of places       | [places.json](../assets/places.json) lists the recordists, licenses, pages and a digest of every source file.                                                                                                                  | [public/audio/places](../apps/client/public/audio/places)   |
| Fallbacks                                | Original procedural synthesis in [transient.ts](../apps/client/play/transient.ts), [weaponTimbres.ts](../apps/client/play/weaponTimbres.ts), [contactTimbres.ts](../apps/client/play/contactTimbres.ts) and `audioEffects.ts`. | Included in the client and worker bundles.                  |

The public MP3s are sufficient to build and validate the game. Keep source WAVs and companion files in the ignored `.data/audio` and `.data/voices` directories. Recorded sources go in `.data/effects`, in one folder per pack ID from `effects.json` or `places.json`. Only run an export when replacing published assets. The score exporter accepts theme names, such as `region3`, and rewrites every theme without them. The voice exporter accepts speaker IDs to limit the scope.

```sh
node --import tsx scripts/score.ts --export region3
node --import tsx scripts/voices.ts --export hero0 resident1
node --import tsx scripts/effects.ts --export rifle ability4
node --import tsx scripts/places.ts --export meadow owl
```

Music is rendered from notes. Clone [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) into `.data/audio/vsco-2-ce` first. [notation.ts](../scripts/score/notation.ts) turns written melodies, chords and patterns into notes and rejects a bar with the wrong length. [orchestra.ts](../scripts/score/orchestra.ts) plays them with the recordings, [seats.ts](../scripts/score/seats.ts) places the players and [mix.ts](../scripts/score/mix.ts) adds the hall. Everything wraps around the end of a loop, so the last bar rings into the first. Drums are retuned to the key. A part with a `role` is brought to the loudness of that role in [theme.ts](../scripts/score/theme.ts). To add or change a region, edit [regions.ts](../scripts/score/regions.ts), keep `scoreClock.ts` equal to its tempo and length, and export that theme.

[score.ts](../scripts/score.ts) levels each layer and encodes it with FFmpeg. [voices.ts](../scripts/voices.ts) cuts a mono clip at each cue, applies short fades and targets −20 dB RMS with peak headroom. It expects one WAV per speaker, such as `hero0.wav`. Vesper’s dry Sound recording uses `limitPeaks` to tame short peaks after gain matching. Existing speakers keep their original gain calculation. A cue with `separate` enabled uses its own file, such as `resident2-0.wav`.

The greetings for Vaelor, Pippa Moss and Mira Goldleaf and the first two Rugged calls use Sound continuations of their respective original recordings. Vaelor’s source for export has 1.44 seconds of silence removed between sentences. Both Rugged cues use the same two-line continuation.

Listen to all of a speaker’s lines together before accepting a new recording. Compare the greeting with both replies, or the hero preview with every call. Check for changes in accent, vocal tone and microphone distance even within a single take. After review, update that speaker’s `sha256` in [voices.json](../assets/voices.json) with the digest of the published MP3 bytes concatenated in cue order. The [audio test](../tests/client.audio.test.ts) flags changed or swapped files. Listening is still needed to judge a new performance.

[effects.ts](../scripts/effects.ts) builds the recorded effects from the recipes for [combat](../scripts/effectRecipes.ts), [defenses and scenery](../scripts/sceneRecipes.ts) and [menus](../scripts/menuRecipes.ts). Each recipe layers an attack, a body, the material and a tail. The [offline mixer](../scripts/effectMixer.ts) finds the onset of each source and matches the finished clip to the loudness of the generated effect named in `like`, or to a level in decibels, so the gains in the combat mix keep their meaning. Use `lift` to move a sound against that level. Exporting named sounds only needs the packs they use. Run the script without `--export` to check the published files. Only add sources whose author released them as CC0, and record the pack in `effects.json` first.

[places.ts](../scripts/places.ts) builds the places from [placeRecipes.ts](../scripts/placeRecipes.ts). It levels each long recording, adds them together, overlaps the end of the loop with its opening and sets the result to -24 LUFS. Distant sounds are cut from the same recordings, made duller and given echoes.

## Storage on the device

The [build](../scripts/soundFiles.ts) moves every file from `public/audio` and `public/voices` to `/assets/` and adds a hash of its contents to the name. Browsers keep those files and reuse them on later visits without asking the server. A changed sound gets a new name, so only that file downloads again. New files in either folder are included automatically. Always fetch a sound through [soundFile](../apps/client/play/soundFile.ts). The built game has no `/audio` or `/voices` folder, and [a test](../tests/client.soundfiles.test.ts) rejects direct addresses. Development serves the plain names.

## Extending the system

- **Recordings.** Add a recipe to `effectRecipes.ts` for every new weapon, contact or ability, or to `sceneRecipes.ts` for a defense or cue, and export it. The [recording tests](../tests/client.recorded.test.ts) fail when one is missing.
- **Weapons.** Add a recipe in `weaponTimbres.ts` and map its weapon ID in both `primary` and `alternate`. Check `reloadCue`, `weaponCue`, trigger timing and `shotMix`. Match the authoritative rules in [weapons.ts](../packages/sim/weapons.ts). Keep each recipe under two seconds and leave room for other simultaneous sounds.
- **Contacts.** Add a recipe in `contactTimbres.ts`, select it from confirmed data in `combatMix.ts` and cover it in the weapon sound tests. Keep simulation, HUD, rendering and audio aligned through the shared impact decoder.
- **Dialogue.** Update the hero lines or resident content, cue text and timing, reviewed basenames and public clips together. A new speaker also needs a matching catalog entry and an update to the speaker ID check in `scripts/voices.ts`.
- **Music.** Add the theme and the published clip. Update `scoreClock.ts`, `Layer` and `soundtrack` as needed, then check the layer list in the audio tests.
- **Places.** Add the name to `beds` or `calls` in `surroundings.ts`, a recipe to `placeRecipes.ts` and the source to `places.json`, then export it. The [place tests](../tests/client.places.test.ts) fail when a file is missing.

## Verification

Run the focused checks from the repository root.

```sh
npm run check:audio
node --import tsx --test tests/client.audio.test.ts tests/client.weaponsound.test.ts tests/client.recorded.test.ts tests/client.places.test.ts
node --import tsx --test tests/client.village-sound.test.ts
```

The asset checks decode the published audio, measure duration and levels, check quiet runs in loops and compare dialogue cues with the scripts. The tests cover the published file lists, score transitions, panning, surface sounds, all 15 weapon families, delayed acknowledgements, impact grouping and waveform limits. See [Code quality](CodeQuality.md) for the full suite and browser prerequisites.

`npm run test:browser` includes [browser.play.ts](../tests/browser.play.ts), which measures the final game mix before, during and after mute, checks loaded layers, and exercises captions, firing and reloading. The [browser benchmark](Performance.md) tracks audio clock progress and node activity.

For a listening check, fire past a training target, then hit it. Listen for a single launch on each discharge and a wooden impact only on contact. Compare short and full bow draws, a sustained staff beam and a charged rifle burst. In a mission, compare a shield block with an armour break, listen for a boss collapse and check whether warnings remain clear under automatic fire. Repeat with sound effects at zero, restore the level, then switch tabs and return. Confirm that old shots stay silent.
