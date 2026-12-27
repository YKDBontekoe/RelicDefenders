# Validation record

These results describe measured scenarios on 27 December 2026. The [quality guide](CodeQuality.md) covers setup. See [performance](Performance.md) for capture methodology, [replication](Replication.md) for the packet size matrix, [balance](Balance.md) for deterministic runs and [deployment](Deploy.md) for production checks.

![A four-player hunt at Emberfall Keep showing an aimed shot and damage number](images/emberfall.png)

## Gameplay and saves

The local game used protocol **5**. The first browser, hunt and latency samples below used shared content **0b6156bbcd56f7d16d7b**. The release includes the subsequent 0.65 m adjustment to both Emberfall launch pads, shared content **304ac907765cdb8ad42f**. This fingerprint covers shared rule code. It stays the same when only the browser renderer, audio, server wrapper or deployment changes. Use a release's Git commit and manifest for exact builds.

| Scenario                      | Evidence                                                                                                                                                                                                                                                                                  | Reproduce                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Rules, database and services  | 212 tests passed, zero skipped. A live private room also rejected invalid commands, restored state on rejoin, checked service access and delivered refunds and seller proceeds privately.                                                                                                 | `npm run test:integration`                         |
| Chrome and WebGPU             | Eight scenarios passed on a desktop Mac. They exercised guest linking, two-factor and recovery code flows on a local test provider, private parties, headquarters, movement, combat, simulated controllers, equipment and screen layouts.                                                 | `npm run test:browser`                             |
| Boss Hunt                     | One real Chrome client and three SDK players completed three waves at Emberfall Keep in 282.488 s. The browser displayed confirmed damage, tracked an item on the map, opened the report, and recovered the unique victory record and inventory after reload.                             | `npm run test:journey`                             |
| Movement                      | On a 60 Hz display the local camera and player advanced on every measured walking and sprinting frame, 62 samples each, with p95 intervals of 16.7 ms. Synthetic coverage exercises higher display rates.                                                                                 | `npm run test:motion`                              |
| Latency                       | Four two-client runs acknowledged 450 movement inputs each, including after a dropped connection. There were no rejected inputs or estimated dropped steps. The highest delay case used 145 ± 60 ms each way, with 326 ms median measured round trip and a 1.346 s rejoin.                | `npm run test:latency`                             |
| Sound                         | The game loaded music, regional ambience and combat layers. The browser's master mute produced measured RMS zero. All 15 loop files and 60 separate speech clips passed validation. A synthetic Chrome audition checked weapon and material cues, voice limits and duplicate suppression. | `npm run check:audio` and [audio checks](Audio.md) |
| Account inventory and economy | The browser completed all 16 equipment slots, pet and rune upgrades, the forge recipes, a purchase, payout, revised trade and fortress decoration across reload. A late-game fixture was delivered twice and granted once.                                                                | `npm run test:collection`                          |

The collection fixture exercises interfaces and settlement rules. It does not measure time to earn a full equipment set. The hunt uses only live encounter rewards. Controller checks simulate the Gamepad API. Timings are local observations from this test machine. They vary with hardware, room load and the actual internet connection.

## Visual review

The WebGPU mission viewer reproduces the same layout, materials and camera without a live party or HUD. The Verdant Ruins approach shows the grain running across the deck with lilies below the walking surface. In Frostveil Pass the peaks now stand outside the walls and the gate opens onto the bridge. See [the terrain checks](Environment.md) and [the close-range boss camera fixture](Rendering.md).

| Verdant Ruins                                                               | Frostveil Pass                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Approaching the timber bridge from the road](images/verdant-crossing.jpg) | ![Clear gateway and blue lights above the iced channel](images/frostveil.jpg) |

## Full-party endurance

An earlier eight-client SDK raid on the bridge and stair build ran all 15 waves in 1,932.815 seconds, including party assembly in headquarters, a unanimous travel vote and three objectives in the last region. It ended in victory at 29.997 simulation steps and 14.898 patches per second. The lead client received about 180 KiB/s. The server recorded 24 settlements, zero settlement retries and zero dropped steps. The accounts held 376 distinct item IDs including starters. The server rejected 186 inputs, including overlapping placements from the automated party. This sample predates the final weapon feedback changes.

To repeat on an **isolated disposable local game**, point `TEST_ORIGIN` at its loopback address and run `node --import tsx tests/live.ts 8 4`. Allow up to 65 minutes. It creates eight guest accounts and persists the rewards. The test reads private server metrics and intentionally does not run through the public gateway.

## What to verify separately

- Review captures as well as assertions. A successful victory test can still expose camera clipping, obscured prompts or a visible texture seam.
- The GPU runs cover the tested desktop hardware. Check additional Windows and Linux GPU drivers, physical gamepads, mixed input devices, different refresh rates and long sessions on lower-end hardware before making wider performance claims.
- The browser suite uses disposable mail and login flows. Real SMTP delivery, Google and Discord callbacks, cross-network voice negotiation, password recovery by mail and a physical second device need their own configured tests.
- A local restore drill and retry tests exercise persistence. Separately test a protected off-host backup, restore timing and operational alerts for the production installation.
- Neither a verified image nor a successful local run proves the public site is serving it. Compare the public release metadata and clients as described in [the release runbook](Deploy.md).
