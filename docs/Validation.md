# Validation record

These results cover local scenarios on 27–29 December 2026 and the first two public deployments. The [quality guide](CodeQuality.md) covers setup. See [performance](Performance.md) for capture methodology, [replication](Replication.md) for the packet size matrix, [balance](Balance.md) for deterministic runs and [deployment](Deploy.md) for production checks.

![A four-player hunt at Emberfall Keep showing an aimed shot and damage number](images/emberfall.png)

## Protocol 7 and saved identities, 29 December 2026

At `a87ec10`, the [hosted quality jobs](CI.md) passed 375 unit tests, 226 simulation tests and 21 database and community tests, with no skips. The separate network job checked stale-client rejection, reconnects, merchant access, private refunds and seller payouts. Both Docker images built. The existing public deployments described below predate these changes.

- **Compatibility.** All 120 [protocol 6 traces](Golden.md) matched after projecting out the six new fields. Every original catalog and skill ID matched. The test suite also pins the complete protocol 7 traces. A client one protocol behind received `REFRESH` with a matching content revision.
- **Timing.** On Linux with Node 24.22.3 and a four-CPU quota, the [latency scenario](../tests/browser.latency.ts) acknowledged 450 inputs in each of four runs, including reconnects. Local startup exceeded the standard readiness wait. A disposable launcher waited longer for readiness and left the test unchanged. The runs estimated 6, 32, 5 and 61 dropped steps respectively under concurrent load. Use these results for functional checks only.
- **Recovery.** In an isolated Chrome 159 guest mission at `652d84a`, a forced HUD error focused **Try again**. Retrying restored the HUD on the original socket. A second error during combat allowed **Return to camp** to leave once. This used the Vulkan SwiftShader software adapter at 960 × 540 and half render scale.
- **Layout.** Twelve before-and-after Chrome comparisons at `3e812fc` matched byte for byte for login, sign-in and a shared control fixture. The viewports were 1440 × 900, 2560 × 1080, 390 × 844 and 844 × 390. Animations were disabled and the 3D scene was excluded.
- **Rendering.** The first frames of a hero and pet preview and a Sky Battery combat scene matched pixel for pixel between `56f3dce` and `a87ec10`. A temporary capture harness read the WebGPU texture before presentation at 480 × 270 with a fixed clock, single sampling, low effects and reduced motion. Ordinary headless screenshots were black. A six-hero gallery with 4× sampling timed out.
- **Limits.** The full browser run stopped during account creation. Separate mobile, controller, Campaign, hunt, graphics, motion and browser benchmark runs timed out on the software adapter. A real WebGPU device is still needed for a [matched performance comparison](Performance.md) and complete interaction checks.

## Indoor siege with shared Defense Units, 29 December 2026

These local checks used protocol **6**, shared revision **8af5eb50e1cfa8dc648d**, Node 24.22.3 on Linux with a four-CPU quota, disposable PostgreSQL databases and loopback Redis.

- Moving the west lever beside the aisle in Crown Hall cleared a blocked approach. With solid switches and Heartstones, a hero walked all [14 indoor routes](../tests/indoor.test.ts) in both directions and both switch positions. Each approach stopped at the face of the Heartstone. Ground enemies reached their assigned objectives.
- Two connected players followed the same walk from the courtyard to the throne, over both stairs to the roof and back to the plaza. They declined the first proposal and entered Prism Crypt together after a second vote.
- Four two-player parties each cleared a different room with shared Defense Units. All eight players received their own gear and best time without advancing Campaign. The [72 solo trials](Balance.md#indoor-siege) recorded 70 victories across six starting classes. Reaper cleared both losing seeds on a second attempt with different defenses and targeting.

## Indoor siege and castle, 28–29 December 2026

These local checks used protocol **5**, shared revision **839c00ddf303dd1135e4**, Node 24.22.3 on Linux and disposable PostgreSQL databases with loopback Redis.

- `npm run test:integration` passed 356 tests with no skips. The network checks also started a party in Prism Crypt, switched the cart track and verified the split attack.
- The [indoor tests](../tests/indoor.test.ts) cover 14 routes in both switch states. A fresh Engineer won each of the four rooms in the [solo runs](../tests/sim.runs.test.ts). The [starter balance comparison](Balance.md#indoor-siege) also exercised all six classes on three seeds. Four additional two-player parties won one room each. Each of the eight players earned their own gear and time without advancing Campaign. A Chrome player and three SDK teammates also cleared Prism Crypt from fresh profiles. After reloading, the browser showed one indoor clear, zero Campaign clears, the stored best time and the room’s own artwork in run history.
- A browser player and three teammates cleared all five waves of Emberfall Keep from fresh profiles in `npm run test:campaign`. Verdant Ruins opened, and the player checked gear and history after a reload before entering the newly unlocked Boss hunt. In a separate four-player `npm run test:journey` with that prerequisite seeded, the party won the hunt. Chrome confirmed the return to combat after the boss entrance and checked the saved rewards and report after reloading.
- The [castle walk](../tests/sim.fortress.test.ts) goes through the Armory to the throne, up either stair to the roof and back to the plaza. Two connected players also tested declining a proposal at the throne and accepting a second one to Prism Crypt. In Chrome, the player walked there at reduced settings and restored full render scale and 4× anti-aliasing at 1280 × 720. After the new frame appeared, **F** opened Crown Hall while aiming. The planner released the cursor. Back returned the player to the throne, where clicking the prompt reopened Crown Hall. **Esc** closed the planner without traveling.
- The [motion tests](../tests/client.motion.test.ts) exercise a long display frame followed by a short one. Three isolated Chrome runs at 1280 × 720, half render scale and reduced effects passed both walk and sprint checks. The [latency scenario](../tests/browser.latency.ts) acknowledged 1,800 inputs across four simulated network conditions, including 145 ± 60 ms each way. The largest reported position error after settling was 0.010 m.

All ten browser scenarios passed in one run, including the throne interaction, navigation to all four rooms, switch previews, the fourth gate on a small screen, placements and remapped controls. Chrome 159 used a software WebGPU adapter for local debugging on Linux with a four-CPU quota. The run used reduced render settings and longer waits for browser actions. Phone sizes and controller input were emulated. These checks do not measure hardware frame rates.

## Expanded Campaign, 28 December 2026

The Mac runs used protocol **5**, shared revision **347f7fd799ad742313d2**, Node 26.7.0 and local PostgreSQL and Redis. These are development and test results. The production record below is separate.

| Scenario          | Observations                                                                                                                                                                                                                                                                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rules and storage | All 326 PostgreSQL integration tests passed. The separate SDK and HTTP checks verified private admission, reconnection, command rejection, service boundaries, payout and refund delivery. The release listener also passed all ten policy tests.                                                                                                                          |
| First clear       | In `npm run test:campaign`, a Chrome player and three SDK teammates finished all five waves of Emberfall Keep from fresh profiles in 653.390 s. The report opened Verdant Ruins and marked Emberfall cleared. Its Boss hunt was playable after a reload. The same activity at Verdant remained locked.                                                                     |
| Party and saves   | A locked chapter and all six non-Campaign modes rejected fresh accounts at admission. Room checks cover invitations, membership changes, unanimous travel and delayed settlement. A victory survives eviction from the last 30 matches.                                                                                                                                    |
| Solo progression  | All ten Campaign finales and all ten hunts cleared using validated builds and ordinary input at the test levels. [Starter balance](Balance.md) reports all 168 gear and strategy trials, including defeats.                                                                                                                                                                |
| Boss hunt         | One Chrome player and three SDK peers with just the prerequisite clear completed the three-wave Cinder Marshal hunt in 310.925 s. A reload restored the report and equipment.                                                                                                                                                                                              |
| Traversal         | The [navigation survey](Environment.md#the-ten-outdoor-battlefields) measured 2.00–2.53 times the previous walkable cells. All 55 approaches accepted a defense and gained at least 30 m of road. The switch tests redirected 10,512 in-flight attackers across lane segments. Lift checks covered walking aboard, interacting, moving between stops and leaving the cage. |
| Chrome            | Ten WebGPU scenarios included all ten region previews, switch states, locked and available actions, compact devices, tactical touch placement, accounts, party play, controller navigation and combat. On a 60 Hz display, walking and sprinting each yielded 62 consecutive moving frames without duplicates. Their p95 intervals were 16.7 and 16.8 ms respectively.     |
| Latency           | Four two-client runs acknowledged all 1,800 movement inputs and estimated zero dropped server steps. One-way injected delays of 0, 40, 90 and 145 ms with jitter gave p95 round trips of 1, 99, 225 and 381 ms. All four ended within 0.009 m of the server position. Each run forced three resyncs.                                                                       |
| Portal clearance  | A low, angled camera on the outer Verdant approach exposed a pier in front of the lens. [The mesh regression](../tests/art-landmarks.test.ts) checks both detail levels at every gate. The revised approach was also inspected in the WebGPU renderer.                                                                                                                     |

The browser Campaign used client `index-CR5omikq.js`. The hunt and controller tests used `index-BqZ7thYE.js`. The latter shows the actual field span in the chapter card. The subsequent gate change in `index-DADO8DAo.js` moved only presentation geometry. All three builds share the same simulation revision.

The final client passed all ten WebGPU scenarios again after the gate adjustment. The offline suite passed 310 tests with four database-only skips. The integration suite passed 326 tests, including a guest who cleared a Campaign map, linked a username and retained access after signing back in.

### Eight-player raid

`npm run test:raid` finished all 15 waves in 2,005.186 seconds across Emberfall Keep, Lantern Quarry and Hollow Observatory. Each of the eight clients received one matching run record. The inventory check found 370 distinct gear IDs including starter equipment. The server recorded 24 settlements with no retries, failures or pending writes.

The server averaged 29.94 simulation steps per second. The lead client received 14.88 updates and 65.9 kB per second. Server tick times were 2.70 ms at the median, 24.02 ms at p95 and 103.19 ms at p99. The counters included 246 step intervals above 60 ms, 113 estimated dropped server steps, 26 rejections and eight resync requests. These figures come from the full local endurance run with other tests running on the same host. See [performance](history/Performance.md) for separate frame pacing measurements.

## Earlier gameplay and saves, 27 December 2026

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
- The [graphics scenario](../tests/browser.graphics.ts) switched between four samples, one and four again in a single WebGPU session. It checked the actual render targets, all nine brush texture levels and the anisotropic sampler. See [measured frame times](history/Performance.md).
- An earlier Boss Hunt capture showed the camera crossing masonry on the way back from the gate. The revised shot holds the boss until the cut. In the repeated hunt the last part of the introduction and the return to the player were both clear. A separate set of portrait captures covered all ten bosses. [Camera tests](../tests/art-assets.test.ts) check the edges of moving weapons and wings.

![The Cinder Marshal still in view at the end of the gate introduction](images/boss-entrance.jpg)

## First production release

The [approved deployment of `95c6d9c`](https://github.com/YKDBontekoe/RelicDefenders/actions/runs/52163802856) verified all 359 release files on the server. An external check matched the release metadata and the hashes of the HTML, JavaScript and audio and checked that private endpoints stayed inaccessible. A separate Chrome session created a guest, visited headquarters, moved, reloaded, entered a campaign, fired and returned to camp over HTTPS and secure WebSockets. The session sent 113 WebSocket frames and received 70. This records the first release only. Subsequent commits require a separate production approval.

The [subsequent account deployment](https://github.com/YKDBontekoe/RelicDefenders/actions/runs/52177140183) served `bde50c2` with username and passkey support. On 28 December, the external release verifier matched the build, protocol, shared content, release manifest, HTML, entry script and audio sample to that release. This check made no changes to player saves.

## Visual review

The WebGPU mission viewer reproduces the same layout, materials and camera without a live party or HUD. The Verdant Ruins approach shows the grain running across the deck with lilies below the walking surface. In Frostveil Pass the peaks now stand outside the walls and the gate opens onto the bridge. See [the terrain checks](Environment.md) and [the close-range boss camera fixture](Rendering.md#combat-feedback).

| Verdant Ruins                                                               | Frostveil Pass                                                                |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| ![Approaching the timber bridge from the road](images/verdant-crossing.jpg) | ![Clear gateway and blue lights above the iced channel](images/frostveil.jpg) |

## Earlier full-party endurance, 27 December 2026

Eight SDK clients met in headquarters, voted to travel and completed all 15 waves in the final region. They defended three objectives in the last wave. The run ended in victory after 1,940.681 s, averaging 29.998 simulation steps and 14.899 patches per second. The lead client received 47.46 KiB/s. All eight players received their private rewards. The accounts held 359 distinct item IDs including starters. The server recorded 24 settlements with no retries, failed saves or dropped steps. It recorded one late step and rejected 542 commands, including automated attempts to place overlapping defenses and use abilities still recharging.

Use `npm run test:raid` for the current version. It starts a disposable loopback game, grants just the required Campaign wins to eight temporary profiles, checks final receipts and inventory, then removes the test database. Allow up to 65 minutes.

## What to verify separately

- Review captures as well as assertions. A successful victory test can still expose camera clipping, obscured prompts or a visible texture seam.
- The GPU runs cover the tested desktop hardware. Check additional Windows and Linux GPU drivers, physical phones, tablets and gamepads, mixed input devices, different refresh rates and long sessions on lower-end hardware before making wider performance claims.
- Account scenarios use disposable logins and virtual authenticators. Check physical passkeys, device sync, Google and Discord callbacks and cross-network voice negotiation separately.
- A local restore drill and retry tests exercise persistence. Separately test a protected off-host backup, restore timing and operational alerts for the production installation.
- Neither a verified image nor a successful local run proves the public site is serving it. Compare the public release metadata and clients as described in [the release runbook](Deploy.md).
