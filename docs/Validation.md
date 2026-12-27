# Validation record

These results describe measured scenarios on 27 December 2026. The [quality guide](CodeQuality.md) covers setup. See [performance](Performance.md) for capture methodology, [replication](Replication.md) for the packet size matrix, [balance](Balance.md) for deterministic runs and [deployment](Deploy.md) for production checks.

![A four-player hunt at Emberfall Keep showing an aimed shot and damage number](images/emberfall.png)

## Gameplay and saves

The local game used protocol **5**. The account update uses shared content **feeabaee0e9c157a3083**. The earlier browser, Boss Hunt, latency and integration checks used **f4ae9887eed6214fe45f**. The earlier endurance sample used **0b6156bbcd56f7d16d7b**, before the 0.65 m adjustment to both Emberfall launch pads. This fingerprint covers shared rule code. It stays the same when only the browser renderer, audio, server wrapper or deployment changes. Use a release's Git commit and manifest for exact builds.

| Scenario                      | Evidence                                                                                                                                                                                                                                                                                  | Reproduce                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| Rules, database and services  | 268 tests passed, zero skipped. A live private room also rejected invalid commands, restored state on rejoin, checked service access and delivered refunds and seller proceeds privately.                                                                                                 | `npm run test:integration`                         |
| Chrome and WebGPU             | Ten scenarios passed on a desktop Mac. They exercised guest linking, two-factor and recovery code flows on a local test provider, private parties, headquarters, movement, combat, simulated controllers, equipment, screen layouts, touch controls and WebGPU quality changes.           | `npm run test:browser`                             |
| Boss Hunt                     | One real Chrome client and three SDK players completed three waves at Emberfall Keep in 275.320 s. The browser displayed confirmed damage, tracked an item on the map, opened the report, and recovered the unique victory record and inventory after reload.                             | `npm run test:journey`                             |
| Movement                      | On a 60 Hz display the local camera and player advanced on every measured walking and sprinting frame, 61 and 62 intervals respectively, with p95 intervals of 16.8 and 16.7 ms. Synthetic coverage exercises higher display rates.                                                       | `npm run test:motion`                              |
| Latency                       | Four two-client runs acknowledged 450 movement inputs each, including after a dropped connection. There were no rejected inputs or estimated dropped steps. The highest delay case used 145 ± 60 ms each way, with 304 ms median measured round trip and a 1.268 s rejoin.                | `npm run test:latency`                             |
| Sound                         | The game loaded music, regional ambience and combat layers. The browser's master mute produced measured RMS zero. All 15 loop files and 60 separate speech clips passed validation. A synthetic Chrome audition checked weapon and material cues, voice limits and duplicate suppression. | `npm run check:audio` and [audio checks](Audio.md) |
| Account inventory and economy | The browser completed all 16 equipment slots, pet and rune upgrades, the forge recipes, a purchase, payout, revised trade and fortress decoration across reload. A late-game fixture was delivered twice and granted once.                                                                | `npm run test:collection`                          |

The collection fixture exercises interfaces and settlement rules. It does not measure time to earn a full equipment set. The hunt uses only live encounter rewards. Controller checks simulate the Gamepad API. Timings are local observations from this test machine. They vary with hardware, room load and the actual internet connection.

## Guest upgrade and passkeys

The account update passed all 270 integration tests, the network service checks and all ten Chrome scenarios. On the same desktop, walking and sprinting each covered 62 measured frame intervals without a duplicate. The p95 times were 16.7 and 16.8 ms respectively. [The migration test](../tests/auth.test.ts) started with a guest, session and inventory using the earlier authentication schema. It installed the new tables and linked the guest. The former cookie stopped working, while a new username sign-in reached the same hero, items, pet and balances. A missing guest cookie prevented registration from creating an empty replacement save.

[The Chrome scenario](../tests/browser.account.ts) rejected an occupied username on an existing guest without losing progress. Retrying under a free name preserved that save. It tested a new account, a password change, sign-in with a different case, authenticator enrollment, time-based codes and a recovery code. A second clean browser profile used [a virtual passkey](../tests/browser.passkey.ts) to load the same player record. Renaming and removing the credential succeeded. Its next sign-in attempt was refused. An emulated phone also signed in by password with WebAuthn unavailable.

## Phone layout and graphics

- Chrome emulated a 390 × 844 phone at 2× pixel density, landscape at 844 × 390, a 1024 × 768 tablet and a switch back to desktop. The [touch scenario](../tests/browser.mobile.ts) combined motion, aiming and firing, used a second finger to cast, released a held stick on rotation, replayed a Codex model, and moved a tier-five turret. The preview kept its 18.3 m range. A separate mortar preview showed both the minimum and maximum range.
- The [graphics scenario](../tests/browser.graphics.ts) switched between four samples, one and four again in a single WebGPU session. It checked the actual render targets, all nine brush texture levels and the anisotropic sampler. See [measured frame times](Performance.md).
- An earlier Boss Hunt capture showed the camera crossing masonry on the way back from the gate. The revised shot holds the boss until the cut. In the repeated hunt the last part of the introduction and the return to the player were both clear. A separate set of portrait captures covered all ten bosses. [Camera tests](../tests/art-assets.test.ts) check the edges of moving weapons and wings.

![The Cinder Marshal still in view at the end of the gate introduction](images/boss-entrance.jpg)

## First production release

The [approved deployment of `95c6d9c`](https://github.com/YKDBontekoe/RelicDefenders/actions/runs/52163802856) verified all 359 release files on the server. An external check matched the release metadata and the hashes of the HTML, JavaScript and audio and checked that private endpoints stayed inaccessible. A separate Chrome session created a guest, visited headquarters, moved, reloaded, entered a campaign, fired and returned to camp over HTTPS and secure WebSockets. The session sent 113 WebSocket frames and received 70. This records the first release only. Subsequent commits require a separate production approval.

## Visual review

The WebGPU mission viewer reproduces the same layout, materials and camera without a live party or HUD. The Verdant Ruins approach shows the grain running across the deck with lilies below the walking surface. In Frostveil Pass the peaks now stand outside the walls and the gate opens onto the bridge. See [the terrain checks](Environment.md) and [the close-range boss camera fixture](Rendering.md#combat-feedback).

| Verdant Ruins                                                               | Frostveil Pass                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Approaching the timber bridge from the road](images/verdant-crossing.jpg) | ![Clear gateway and blue lights above the iced channel](images/frostveil.jpg) |

## Full-party endurance

Eight SDK clients met in headquarters, voted to travel and completed all 15 waves in the final region. They defended three objectives in the last wave. The run ended in victory after 1,940.681 s, averaging 29.998 simulation steps and 14.899 patches per second. The lead client received 47.46 KiB/s. All eight players received their private rewards. The accounts held 359 distinct item IDs including starters. The server recorded 24 settlements with no retries, failed saves or dropped steps. It recorded one late step and rejected 542 commands, including automated attempts to place overlapping defenses and use abilities still recharging.

To repeat on an **isolated disposable local game**, point `TEST_ORIGIN` at its loopback address and run `node --import tsx tests/live.ts 8 4`. Allow up to 65 minutes. It creates eight guest accounts and persists the rewards. The test reads private server metrics and intentionally does not run through the public gateway.

## What to verify separately

- Review captures as well as assertions. A successful victory test can still expose camera clipping, obscured prompts or a visible texture seam.
- The GPU runs cover the tested desktop hardware. Check additional Windows and Linux GPU drivers, physical phones, tablets and gamepads, mixed input devices, different refresh rates and long sessions on lower-end hardware before making wider performance claims.
- Account scenarios use disposable logins and virtual authenticators. Check physical passkeys, device sync, Google and Discord callbacks and cross-network voice negotiation separately.
- A local restore drill and retry tests exercise persistence. Separately test a protected off-host backup, restore timing and operational alerts for the production installation.
- Neither a verified image nor a successful local run proves the public site is serving it. Compare the public release metadata and clients as described in [the release runbook](Deploy.md).
