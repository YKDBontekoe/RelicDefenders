# Browser and room performance

## Reproduce the workload

Run the following from the repository root with Node.js 24 or newer, Docker Compose and a WebGPU-capable desktop Chrome. [Code quality](CodeQuality.md) covers the test databases and local service overrides.

```sh
npm ci
npm run db
npm run build
npm run bench:browser
```

The benchmark uses a free loopback port, a disposable PostgreSQL database and a fresh Chrome profile. The server serves the production Vite assets with local test authentication and no external sign-in or mail providers. It creates private invitations for the additional players. The runner closes the room, shuts down the server and drops its database. It replaces `.artifacts/quality/bench.jsonl` on each run. The file contains machine and build metadata followed by one record per measured phase. It includes no packet contents, invite codes, audio recordings or account details.

The defaults are 1920 × 1080 (16∶9) and 3840 × 1080 (32∶9), with 1, 4 and 8 party members at each resolution. Override one or more dimensions for a short diagnostic run.

```sh
BENCH_PLAYERS=8 BENCH_WIDTH=3840 BENCH_SECONDS=4 npm run bench:browser
```

`BENCH_PLAYERS` accepts 1, 4 or 8. `BENCH_WIDTH` accepts 1920 or 3840. `BENCH_SECONDS` accepts 2 to 30 and defaults to 6. Combat runs for eight additional seconds to include enemy contact and reloading. The test stops on a page exception, a failed room transition, a missing HUD or audio clock, an incorrect number of seats or defenses, a change to the requested game resolution, or combat without visible enemies, ammunition use and audio node activity.

## Workload

One real Chrome client runs WebGPU, the full HUD, movement prediction, Web Audio and the optional performance overlay at default quality and a requested render scale of 1. The sample starts after the relevant phase appears. The player creates an Engineer, visits camp and headquarters, votes to travel, places a bolt turret with the tactical build controls, upgrades it, readies up and fights with mouse and keyboard. The player moves, locks targets, fires an assault rifle and uses abilities. Every additional seat uses its own authenticated Colyseus connection, submits inputs and legal placement and readiness commands, aims at live enemies and uses class abilities. Each player builds one defense before combat.

One and four players visit Emberfall Keep in Campaign. Eight players enter a Raid from the same destination. All sessions use Normal difficulty without modifiers. Combat samples cover the opening wave. Room sizes include the browser seat. Camp has one local player without an active room. Only the Chrome seat renders the game.

## Measurements

Frame times come from consecutive Chrome `requestAnimationFrame` timestamps in the running game. FPS divides the interval count by their total duration. Percentiles use nearest ranks. The performance overlay checks the canvas dimensions and exposes renderer draw counts and Babylon Lite's GPU timestamp-query interval when available. The draw and GPU counters update about once per second. GPU timestamps include the two timing markers, arrive asynchronously and cover the submitted GPU work. CPU time, the HTML HUD and the timing of the final display are separate. A 60 Hz browser can hide available headroom.

Playwright counts WebSocket message payload bytes to and from Chrome. The server counts encoded room payloads across all connected seats, including public, private and control messages. These have different boundaries, and neither includes TLS, TCP or IP headers. The test samples `/metrics` at each phase boundary. Server step times cover simulation, pending reward handling and outgoing state patches. Each server percentile summarizes its rolling history of up to 3,600 steps at the end of a phase, so it can also include the preceding workload. Tick and patch rates use elapsed counter differences within the phase.

Chrome DevTools reports the browser JavaScript heap, the sample rate and elapsed time of the realtime Web Audio context, and the number of new audio nodes. These verify the audio workload without recording playback or assessing sound quality. Process RSS is the server's resident memory. Heap and RSS are snapshots taken at the end of each phase. Position corrections are the largest sampled local prediction discrepancy in the last 15 authoritative updates. Initial navigation duration comes from the browser's Navigation Timing entry.

The test covers a single local game server, a single browser view, the active first wave and low-latency loopback connections. It leaves sustained late-wave performance, remote jitter, independent client machines and display latency unmeasured. Use `node --import tsx tests/sim.bench.ts` for controlled high enemy counts and `node --import tsx tests/patch.bench.ts` for paired full and incremental payloads. Those synthetic workloads measure separate parts of the game.
