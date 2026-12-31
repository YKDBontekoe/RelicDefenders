# Browser and room performance

Use the [measurement history](history/Performance.md) for previous hardware, builds and sample sizes. For a regression check, measure both revisions on the same machine and compare the same phase, viewport and party size. Record the Git and content revisions, protocol, browser, GPU adapter, operating system, Node version and background activity. Keep other GPU workloads idle. A software adapter can verify functionality but cannot establish hardware frame rates.

## Timing and rendering budgets

| Component                                                   | Budget or limit                                                                                               | How to interpret it                                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Mission clock](../apps/server/timestep.ts)                 | 30 Hz, about 33.3 ms per step                                                                                 | A stalled room can catch up at most five steps per wake. Check `late` and `dropped` alongside step duration.                                                 |
| [Normal replication](Replication.md)                        | 15 Hz, about 66.7 ms between updates                                                                          | Each room publishes on alternating steps. Compare update gaps with the time from input to acknowledgment.                                                    |
| [Presentation](../apps/client/play/prediction.ts)           | One interval per display refresh, about 16.7 ms at 60 Hz or 8.3 ms at 120 Hz                                  | The frame budget includes all work before presentation. Inspect the interval distribution and repeated poses even when average FPS reaches the refresh rate. |
| [Backing targets](../apps/client/render/core/resolution.ts) | At 4× MSAA, 2.1 million pixels on touch and 8.3 million on desktop. At 1×, 4.2 and 12.5 million respectively. | Both axes are capped at 8,192 pixels. Record actual canvas dimensions, since a requested scale of 1 can still produce a denser camp view.                    |

The browser benchmark checks the workload and reports timings. It has no universal FPS pass mark. The [software WebGPU comparison](history/Performance.md#software-webgpu-comparison-29-december-2026) records a matched solo sample with its limits. For separate rendering tests, see [edge quality and frame cost](Rendering.md#edge-quality-and-frame-cost).

## Reproduce the workload

Run the following from the repository root with Node.js 24, Docker Compose and a WebGPU-capable desktop Chrome. [Code quality](CodeQuality.md) covers the test databases and local service overrides.

```sh
npm ci --include=dev --ignore-scripts
npm run db
npm run build
npm run bench:browser
```

The [browser benchmark](../tests/browser.bench.ts) uses a free loopback port, a disposable PostgreSQL database and a fresh Chrome profile. The server serves the production Vite assets with local test authentication and no external sign-in providers. It creates private invitations for the additional players. The runner closes the room, shuts down the server and drops its database. **Copy `.artifacts/quality/bench.jsonl` before the next run.** The runner replaces it at startup. The file contains machine and build metadata followed by one record per measured phase. It includes no packet contents, invite codes, audio recordings or account details.

The default run records 20 windows, one camp and nine room windows per width. The defaults are 1920 × 1080 (16∶9) and 3840 × 1080 (32∶9), with 1, 4 and 8 party members at each resolution. Override one or more dimensions for a short diagnostic run.

```sh
BENCH_PLAYERS=8 BENCH_WIDTH=3840 BENCH_SECONDS=4 npm run bench:browser
```

`BENCH_PLAYERS` accepts 1, 4 or 8. `BENCH_WIDTH` accepts 1920 or 3840. `BENCH_SECONDS` accepts 2 to 30 and defaults to 6. Combat runs for eight additional seconds to include enemy contact and reloading. The test stops on a page exception, a failed room transition, a missing HUD or audio clock, an incorrect number of seats or defenses, a change to the requested game resolution, or combat without visible enemies, ammunition use and audio node activity.

## Workload

One real Chrome client runs WebGPU, the full HUD, movement prediction, Web Audio and the optional performance overlay at default quality and a requested render scale of 1. The runner waits for the relevant phase, seat count and a nonzero draw count, then settles for 500 ms before sampling. The player creates an Engineer, visits camp and headquarters, votes to travel, places a bolt turret with the tactical build controls, upgrades it, readies up and fights with mouse and keyboard. The player moves, locks targets, fires an assault rifle and uses abilities. Every additional seat uses its own authenticated Colyseus connection, submits inputs and legal placement and readiness commands, aims at live enemies and uses class abilities. Each player builds one defense before combat.

One and four players visit Emberfall Keep in Campaign. Eight players enter a Raid from the same destination. The [campaign fixture](../tests/campaign.fixture.ts) prepares the prerequisite victories only for disposable test accounts. All sessions use Normal difficulty without modifiers. Combat samples cover the opening wave. Room sizes include the browser seat. Camp has one local player without an active room. Only the Chrome seat renders the game.

## Measurements

Frame times come from consecutive Chrome `requestAnimationFrame` timestamps in the running game. FPS divides the interval count by their total duration. Browser frame percentiles use nearest ranks. The performance overlay checks the canvas dimensions and exposes renderer draw counts and Babylon Lite's GPU timestamp-query interval when available. The draw and GPU counters update about once per second. GPU timestamps include the two timing markers, arrive asynchronously and cover the submitted GPU work. CPU time, the HTML HUD and the timing of the final display are separate. A 60 Hz browser can hide available headroom.

Playwright counts WebSocket message payload bytes to and from Chrome. The server counts encoded room payloads across all connected seats, including public, private and control messages. These have different boundaries, and neither includes TLS, TCP or IP headers. The test samples `/metrics` at each phase boundary. Server step times cover simulation, pending reward handling and outgoing state patches. The [server](../apps/server/metrics.ts) sorts up to 3,600 recent step durations and selects the zero-based index `floor((n - 1) × q)` for percentile fraction `q`. This rolling history can include the preceding workload. Tick and patch rates use elapsed counter differences within the phase.

Chrome DevTools reports the browser JavaScript heap, the sample rate and elapsed time of the realtime Web Audio context, and the number of new audio nodes. These verify the audio workload without recording playback or assessing sound quality. Process RSS is the server's resident memory. Heap and RSS are snapshots taken at the end of each phase. Position corrections are the largest sampled local prediction discrepancy in the last 15 authoritative updates. Initial navigation duration comes from the browser's Navigation Timing entry.

The test covers a single local game server, a single browser view, the active first wave and low-latency loopback connections. It leaves sustained late-wave performance, remote jitter, independent client machines and display latency unmeasured. Use `node --import tsx tests/sim.bench.ts` for controlled high enemy counts and `node --import tsx tests/patch.bench.ts` for paired full and incremental payloads. Append `--crowd` to either for 200 to 1,000 enemies. Those synthetic workloads measure separate parts of the game.

## Scene presentation benchmark

Run `node --import tsx tests/client.scene-bench.ts` to time the renderer's CPU work without a GPU. It draws headquarters and an eight-seat Raid with 25, 100 and 200 enemies through the real camera, mission scene and model recipes. The recorder packs poses like the live batch writer. The table separates the first frame, geometry built later and steady frames from a second pass. Append `--models` to list the slowest meshes. It excludes shader compilation, GPU uploads, the HUD and networking. Append `--crowd` for 200 to 1,000 enemies. `kTris` and `kShadow` are the average thousands of triangles in the main and shadow pass over a full turn.

## Five-wave density benchmark

Run `node --import tsx tests/sim.wave-bench.ts` from the checkout root. To isolate one trial, append a seat count and a seed, for example `node --import tsx tests/sim.wave-bench.ts 8 1789`. The [benchmark](../tests/sim.wave-bench.ts) follows the shipped spawn schedule. It runs the first five Emberfall Keep waves for each combination of 1, 4 and 8 seats and seeds 42, 256 and 1789. Campaign uses level-one Engineers. The eight-seat Raid uses level-21 Engineers and stops before the next region. The [controllers](../tests/sim.fixture.ts) place defenses, ready immediately and send combat inputs. The comparison ends when wave five resolves, before the victory collection interval.

To profile an eight-person Apocalypse party, run `WAVE_DIFFICULTY=5 WAVE_LEVEL=85 node --import tsx tests/sim.wave-bench.ts 8 256`. Difficulty indices start at zero on Normal. Use the same level, seed and party size to compare changes to combat. Check the phase and wave count before comparing averages, since a defeat ends the measurement early.

The JSON lines report scheduled and actual spawns, including short-lived reinforcements, and live enemies after every step. The tick sample includes simulation, reward draining, 15 Hz public and per-seat private snapshots, delta calculation and MessagePack encoding. Full frames recur every 300 ticks. Bot decisions, database writes, browser rendering and socket delivery are outside the timed interval. Payload rates count application bytes per simulated second per recipient. Peak resident memory samples the Node process once per simulated second, including allocations from earlier trials. Compare these numbers to the [measurement history](history/Performance.md) on the same host. Use the browser workload above for client FPS and actual socket rates.

For a separate memory diagnosis, run each command in its own Node process. The optional probe reports bytes after explicit garbage collection at startup, at the end of wave five and after disposal. The second command discards private drops in the fixture immediately after generation. Check that the two runs have identical wave lengths and objective health. Exclude these runs from timing comparisons.

```sh
node --expose-gc --import tsx tests/sim.wave-bench.ts 8 256 --memory
node --expose-gc --import tsx tests/sim.wave-bench.ts 8 256 --memory-without-drops
```

## Delayed connections on loopback

Run `npm run test:latency` with the local dependencies running and the game already built. The integration runner starts a temporary game on a free loopback port and removes its database on exit. Each SDK admission opens a single-use loopback relay. It delays opaque TCP chunks in both directions using independent seeded uniform jitter, keeping delivery ordered. Consecutive chunks can queue behind a slower one. Operating-system scheduling and chunk boundaries vary across runs. The relay never logs payloads or changes system network settings.

The guest runs the production prediction, reconciliation and interpolation functions in Node. The harness supplies in-memory preferences and minimal DOM stubs during module initialization. It schedules inputs at 30 Hz and evaluates positions at 60 Hz. HTTP requests, including readmission, use direct loopback. This is a controlled WebSocket delay test. It does not measure browser rendering, display latency, geographic routing, packet loss, constrained bandwidth or actual internet conditions.

The [two-seat scenario](../tests/browser.latency.ts) uses one-way targets of 0, 40 ± 12, 90 ± 30 and 145 ± 60 ms. For each profile it checks 450 guest movement acknowledgments across headquarters, travel, combat and reconnect. [The movement check](../tests/latency.motion.ts) requires both the local prediction and the leader’s view to converge within 1 cm of the guest’s authoritative position after stopping.

Compare the measured hold, SDK ping, snapshot gap and input-to-acknowledgment percentiles separately. An acknowledgment includes server scheduling and replication. One snapshot can acknowledge several inputs. Each profile has one travel and reconnect observation. Rejoin timing includes disconnect detection, a deliberate 350 ms pause, readmission and restoration of both seats.

## Room timer pacing

The [room timer](../apps/server/timestep.ts) schedules fixed steps against a monotonic deadline. The [room](../apps/server/rooms.ts) counts a gap above 60 ms between steps as late. It records excess wall-clock intervals beyond the five-step catch-up cap as dropped. Simulation time still advances in equal steps.

Run `node --import tsx tests/server.cadence.ts` to compare the Colyseus fixed timer and the room timer on the same event loop for one minute. The [fixture](../tests/server.cadence.ts) measures callback gaps in empty loops. Use the connected browser workload to include game logic, rendering and delivery.

## Motion at display refresh

Local prediction integrates a copy of the body with the same movement and collision code, then samples the fraction of the tick left on the display clock. The browser never commits this extra sample to the input queue. A launch, jump, dodge, teleport or contact with a wall still resolves on the authoritative fixed step. Camera, avatar, world labels and minimap see the same pose. Other players, enemies and projectiles use a [four-tick buffer](../apps/client/play/remoteClock.ts) indexed by simulation time. A late delivery can move the clock gradually, with a reset after a long suspension.

Reproduce with `npm run test:motion` after `npm run build` and `npm run db`. The test drives a new guest through an open stretch of the courtyard. It reads the rendered minimap arrow position from the same frame used by the 3D camera, after 220 ms of acceleration and across 1.04 seconds per direction. The [motion check](../tests/browser.motion.ts) requires more than 12 measured strides in each direction, positive average speed, fewer than 9% repeated positions and a speed coefficient of variation below 0.35. These are brief steady-state samples. They do not measure display scanout, input hardware or every route.

`node --import tsx --test tests/client.motion.test.ts` covers synthetic display rates of 60, 90, 120 and 144 Hz, unchanged command sequence and movement flags, a blocked sprint, a long-distance move, uneven snapshot deliveries and orbiting the visible target while retaining the submitted shot direction.
