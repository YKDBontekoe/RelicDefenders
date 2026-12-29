# Performance measurements from December 2026

These results describe the builds and hardware listed with each experiment. Use the [current performance guide](../Performance.md) to plan a matched comparison. The timestamps on the motion and environment sections identify when those observations entered the repository.

## Browser measurement method

Each default run sampled one rendered Chrome client at 1920 × 1080 and 3840 × 1080. At each width it measured camp once and headquarters, construction and first-wave combat with one, four and eight players. Additional seats used authenticated SDK clients. The one- and four-player groups played Campaign. The eight-player group played Raid. The Engineer built and upgraded a turret, moved, fired and used abilities. Each peer also placed a defense. The HUD, audio engine, performance overlay and local server were active.

The default windows ran for six seconds, extended to fourteen in combat. Frame intervals came from consecutive animation callbacks. FPS divides the interval count by its duration. Browser frame percentiles use nearest ranks. Draw and GPU counters update about once per second. Room step percentiles summarize a rolling window of up to 3,600 steps, which can include earlier phases. Browser traffic counts WebSocket message payloads for one seat. Room traffic counts encoded payloads for all seats. Both exclude transport headers. Heap and resident memory were sampled at the end of each phase.

## Expanded battlefields, 28 December 2026

**Combat averaged 59.57–60.00 fps** across all six battle samples. In headquarters, the first ultrawide runs with one and eight players missed frames. The table retains those original samples. The solo repeat held 60.00 fps. Eight players in the ultrawide headquarters averaged 55.85 fps on a second pass. On this machine, the eight-player headquarters is the most useful scene for checking a missed frame budget.

The client recorded on 28 December (`index-DADO8DAo.js`, content `347f7fd799ad742313d2`, protocol 5) ran in headless Chrome 158.0.8127.107 on an Apple M3 Pro with Apple Metal 3, Node 26.7.0 and local services. [The workload](#browser-measurement-method) produced 10,016 intervals over 168.4 seconds in 20 samples. The camp and all six preparation windows averaged 60.00 fps. The eight-seat case used a separate local raid from the [endurance check](../Validation.md). The machine also hosted that endurance run during the measurements.

| Width | Players | Scene  |   FPS | p50 / p95 / p99 ms | Draws p50 |
| ----: | ------: | ------ | ----: | -----------------: | --------: |
|  1920 |       1 | HQ     | 59.67 | 16.7 / 16.8 / 16.8 |       283 |
|  1920 |       1 | Combat | 60.00 | 16.7 / 16.8 / 16.8 |        62 |
|  1920 |       4 | HQ     | 60.00 | 16.7 / 16.7 / 16.8 |       309 |
|  1920 |       4 | Combat | 60.00 | 16.7 / 16.7 / 16.8 |        91 |
|  1920 |       8 | HQ     | 60.00 | 16.7 / 16.7 / 16.8 |       335 |
|  1920 |       8 | Combat | 60.00 | 16.7 / 16.7 / 16.8 |       117 |
|  3840 |       1 | HQ     | 53.85 | 16.7 / 33.3 / 33.4 |       313 |
|  3840 |       1 | Combat | 60.00 | 16.7 / 16.7 / 16.8 |        65 |
|  3840 |       4 | HQ     | 60.00 | 16.7 / 16.7 / 16.8 |       323 |
|  3840 |       4 | Combat | 59.93 | 16.7 / 16.8 / 16.8 |        95 |
|  3840 |       8 | HQ     | 53.69 | 16.7 / 33.3 / 33.4 |       347 |
|  3840 |       8 | Combat | 59.57 | 16.7 / 16.7 / 16.8 |       119 |

All phases reported zero dropped server steps and zero resyncs. The four-seat ultrawide fight recorded one rejected command. The highest late-step count in a window was three. The browser's sound clock advanced 168.69 seconds. To repeat the two ultrawide checks, use `BENCH_PLAYERS=1 BENCH_WIDTH=3840 npm run bench:browser` and then repeat with `BENCH_PLAYERS=8`. Preserve `.artifacts/quality/bench.jsonl` before the next run.

### Isolating the new terrain shader

Using the same 3840 × 1080 viewer and geometry, I measured all GPU tasks across 180 frames per sample with 4× MSAA. The first and last samples used the current shader. The intervening samples used the previous shader from `bde50c2` and a local diagnostic that held the surface style constant. All samples rounded to 60 fps. Shader cost increased in this comparison. The viewer omits the live room, HUD and network, so it cannot establish a single cause for the longer intervals in the live test.

| GPU total, median / p95 |  Full headquarters | Walking in headquarters |
| ----------------------- | -----------------: | ----------------------: |
| Current                 | 13.566 / 16.843 ms |      10.879 / 13.238 ms |
| Previous shader         | 12.452 / 15.335 ms |       9.896 / 12.386 ms |
| Constant paving style   | 13.107 / 15.794 ms |      10.289 / 12.517 ms |
| Current, repeat         | 13.828 / 16.318 ms |      11.141 / 13.042 ms |

## WebGPU anti-aliasing and mobile update, 27 December 2026

The public release at `95c6d9c` and the new game client (`index-QEO5yPw5.js`, content `f4ae9887eed6214fe45f`) each averaged **60.00 fps in every measured phase** on the development Mac. Both used the same default [browser workload](#browser-measurement-method) on loopback. The new build enabled 4× MSAA, mipmapped material masks and anisotropic filtering. This measures a 60 Hz desktop browser. Touch emulation tests layout and input separately.

| Local build                            | Intervals | Lowest phase average | Largest phase p95 / p99 | Late steps | Rejected commands |
| -------------------------------------- | --------: | -------------------: | ----------------------: | ---------: | ----------------: |
| Public release `95c6d9c`               |    10,100 |            60.00 fps |          16.8 / 16.8 ms |          0 |                 1 |
| Desktop UI update                      |    10,078 |            58.01 fps |          16.8 / 33.3 ms |          1 |                 0 |
| First 4× MSAA pass                     |     9,917 |            48.70 fps |          33.4 / 33.4 ms |          1 |                 7 |
| Updated renderer and animated defenses |    10,100 |            60.00 fps |          16.8 / 16.8 ms |          0 |                 3 |

Each row covers 20 samples at 1920 × 1080 and 3840 × 1080 with a single Chrome client and up to seven SDK peers. No run recorded a resync or a dropped server step. The final three rejected commands occurred during four-player combat at both sizes and eight-player combat at 3840 × 1080. Those counts describe simulation commands. The eight-player browser received 29.54 and 31.17 KiB/s in combat. Each of the final six combat windows measured 841 frame intervals with a p99 of 16.8 ms.

Other captures overlapped the intermediate UI run. In the first multisampled run the ultrawide headquarters windows averaged 57.01, 48.70 and 49.37 fps with one, four and eight players. Machine activity varied across builds, so the comparison below isolates the shader change. All four browser runs used headless Chrome 158.0.8127.107, WebGPU `apple metal-3`, Node.js v26.7.0 and protocol 5 on an Apple M3 Pro with 18 GiB RAM.

### Isolating the multisampled shader cost

In a separate 3840 × 1080 WebGPU scene test, both versions used four samples per pixel. The new path reserves fragment discard for dissolving actors and camera cutaways. Other opaque batches can use an unrestricted depth test. The mesh buffers, poses and draw order stayed the same.

| Scene                                  | Original GPU median / p95 | Revised GPU median / p95 |
| -------------------------------------- | ------------------------: | -----------------------: |
| Furnished headquarters                 |        15.335 / 15.466 ms |         8.323 / 8.585 ms |
| Walking through headquarters           |        11.534 / 13.107 ms |         6.226 / 7.078 ms |
| Boss and crowded gate                  |        10.289 / 10.551 ms |         5.702 / 5.964 ms |
| Allies and towers in the shoulder view |          9.699 / 9.765 ms |         6.554 / 6.619 ms |

Each scene warmed up for 60 animation frames and ran for another 240. The instrumented fixture recorded Babylon Lite's latest GPU task span (`totalDurationMs`) from the first task to the last. The numbers exclude the HTML interface and networking. They use a separate counter from the in-game overlay. Both runs held 60 fps. All four revised scenes had a 16.7 ms p95 animation frame interval with no intervals above 25 ms.

## Earlier local results on 27 December 2026

The default 20 samples covered **10,100 frame intervals over about 168 seconds**. Every phase averaged 60.00 fps in this headless Chrome run. The slowest phase p99 was 16.8 ms. The eight-player combat samples delivered 28.16–30.07 KiB/s to the rendered player. The server's highest observed rolling p99 was 2.947 ms per step. Only three to seven enemies were simultaneously visible to the sampler in these opening waves. A separate dense-wave test is essential before drawing any capacity conclusions.

- Apple M3 Pro, 18 GiB RAM, macOS 27.0.1. The browser, SDK peers, server and local services shared this development machine with other activity.
- Headless Chrome 158.0.8127.107, WebGPU adapter `apple metal-3`, Node.js v26.7.0, protocol 5, content `f763886a89b531fb6014`. The initial navigation entry reported 66.7 ms on loopback. Account creation, entering camp and subsequent asset loading take additional time.
- The 1920 × 1080 game canvas had 2,073,600 pixels. Camp automatically supersampled to 2074 × 1167 or 2,420,358 pixels. The 3840 × 1080 canvas had 4,147,200 pixels throughout. Both viewports used the default quality preset and scale 1.
- The 48 kHz Web Audio clock advanced 168.63 seconds across the measurement windows. No page errors were reported.

### Client frames

Width identifies the viewport in pixels. Both viewports were 1080 pixels tall. Build includes the tactical map and tower panel after placement and an upgrade. GPU and draw medians are from the lower-frequency renderer counter samples.

| Width | Scene  | Players |   FPS | p50 / p95 / p99 ms | Draws p50 | GPU p50 ms | JS heap MiB |
| ----- | ------ | ------: | ----: | -----------------: | --------: | ---------: | ----------: |
| 1920  | Camp   |       1 | 60.00 | 16.7 / 16.7 / 16.8 |        28 |       0.21 |       11.33 |
| 1920  | HQ     |       1 | 60.00 | 16.7 / 16.8 / 16.8 |        98 |       0.21 |       16.95 |
| 1920  | Build  |       1 | 60.00 | 16.7 / 16.7 / 16.8 |        51 |       0.19 |       24.56 |
| 1920  | Combat |       1 | 60.00 | 16.7 / 16.8 / 16.8 |        61 |       0.19 |       24.76 |
| 1920  | HQ     |       4 | 60.00 | 16.7 / 16.7 / 16.8 |       122 |       0.26 |       16.80 |
| 1920  | Build  |       4 | 60.00 | 16.7 / 16.7 / 16.8 |        73 |       0.31 |       22.06 |
| 1920  | Combat |       4 | 60.00 | 16.7 / 16.7 / 16.8 |        90 |        0.2 |       18.03 |
| 1920  | HQ     |       8 | 60.00 | 16.7 / 16.7 / 16.8 |       138 |       0.37 |       20.41 |
| 1920  | Build  |       8 | 60.00 | 16.7 / 16.7 / 16.8 |        87 |       0.31 |       41.09 |
| 1920  | Combat |       8 | 60.00 | 16.7 / 16.8 / 16.8 |       113 |        0.2 |       22.22 |
| 3840  | Camp   |       1 | 60.00 | 16.7 / 16.8 / 16.8 |        28 |        0.2 |       38.24 |
| 3840  | HQ     |       1 | 60.00 | 16.7 / 16.8 / 16.8 |       116 |       0.21 |       16.60 |
| 3840  | Build  |       1 | 60.00 | 16.7 / 16.7 / 16.8 |        51 |       0.23 |       23.99 |
| 3840  | Combat |       1 | 60.00 | 16.7 / 16.7 / 16.8 |        62 |        0.2 |       29.03 |
| 3840  | HQ     |       4 | 60.00 | 16.7 / 16.7 / 16.8 |       130 |       0.22 |       39.27 |
| 3840  | Build  |       4 | 60.00 | 16.7 / 16.8 / 16.8 |        73 |       0.26 |       24.17 |
| 3840  | Combat |       4 | 60.00 | 16.7 / 16.7 / 16.8 |        90 |       0.14 |       33.71 |
| 3840  | HQ     |       8 | 60.00 | 16.7 / 16.7 / 16.8 |       148 |       0.27 |       42.37 |
| 3840  | Build  |       8 | 60.00 | 16.7 / 16.7 / 16.8 |        87 |       0.25 |       32.40 |
| 3840  | Combat |       8 | 60.00 | 16.7 / 16.7 / 16.8 |       117 |       0.24 |       39.32 |

### Simulation and transport

All measurements below use one active room. During these windows the server recorded 15 intervals exceeding 60 ms between scheduled steps, no estimated dropped steps, no resync requests and no rejected inputs. The largest sampled browser ping p99 was 4 ms. Event scheduling and the time spent executing a step are separate measurements.

| Width | Scene  | Players | Tick / patch Hz | Step p50 / p95 / p99 ms | Down / up KiB/s | Room KiB/s | RSS MiB |
| ----- | ------ | ------: | --------------: | ----------------------: | --------------: | ---------: | ------: |
| 1920  | HQ     |       1 |   29.95 / 14.89 |   0.251 / 0.633 / 0.771 |     0.91 / 2.95 |       0.87 |  253.69 |
| 1920  | Build  |       1 |   30.06 / 15.03 |   0.243 / 0.617 / 0.854 |     1.32 / 1.17 |       1.29 |  259.31 |
| 1920  | Combat |       1 |   29.98 / 15.03 |   0.266 / 0.732 / 1.007 |     7.01 / 3.25 |       6.96 |  198.53 |
| 1920  | HQ     |       4 |   30.00 / 15.00 |   0.266 / 0.764 / 1.089 |     2.04 / 2.94 |       8.08 |  181.55 |
| 1920  | Build  |       4 |   29.93 / 14.88 |   0.264 / 0.796 / 1.278 |     2.23 / 1.16 |       8.74 |  183.77 |
| 1920  | Combat |       4 |   30.05 / 15.03 |   0.282 / 0.933 / 1.561 |    13.94 / 3.25 |      55.53 |  184.22 |
| 1920  | HQ     |       8 |   29.99 / 15.08 |   0.283 / 0.996 / 1.579 |     3.46 / 2.95 |      27.65 |  150.89 |
| 1920  | Build  |       8 |   29.84 / 14.84 |   0.283 / 1.062 / 1.683 |     3.68 / 1.17 |      29.09 |  142.47 |
| 1920  | Combat |       8 |   30.02 / 15.01 |   0.336 / 1.215 / 1.804 |    28.16 / 3.24 |     224.35 |  144.88 |
| 3840  | HQ     |       1 |   30.00 / 15.00 |   0.316 / 1.193 / 1.802 |     0.92 / 2.94 |       0.87 |  130.31 |
| 3840  | Build  |       1 |   29.84 / 14.84 |   0.299 / 1.179 / 1.769 |     1.32 / 1.16 |       1.28 |  115.94 |
| 3840  | Combat |       1 |   30.01 / 15.04 |     0.3 / 1.142 / 1.706 |     7.11 / 3.25 |       7.08 |  117.23 |
| 3840  | HQ     |       4 |   30.25 / 15.04 |   0.308 / 1.163 / 1.755 |     2.00 / 2.93 |       7.81 |  123.78 |
| 3840  | Build  |       4 |   30.17 / 15.17 |    0.316 / 1.19 / 1.802 |     2.15 / 1.17 |       8.49 |  124.47 |
| 3840  | Combat |       4 |   29.99 / 15.03 |   0.323 / 1.211 / 1.826 |    15.18 / 3.25 |      60.42 |  123.56 |
| 3840  | HQ     |       8 |   30.17 / 15.00 |   0.323 / 1.273 / 1.962 |     3.40 / 2.94 |      26.86 |  124.86 |
| 3840  | Build  |       8 |   30.13 / 15.06 |    0.322 / 1.278 / 1.94 |     3.90 / 1.17 |      31.21 |  126.50 |
| 3840  | Combat |       8 |   29.91 / 14.96 |   0.366 / 1.615 / 2.947 |    30.07 / 3.25 |     239.34 |  105.94 |

### What happened during combat

The columns show sampled peaks, including combined damage for the current towers and non-tower damage credited to the browser's player. The four-player 1920 run spent rifle ammunition and dealt tower damage, with no non-tower damage credited to that player in the sampled window. Zero sampled projectiles can occur with hitscan attacks and short-lived effects between overlay updates. The final column rounds the largest sampled correction to hundredths of a metre.

| Width | Players | Towers | Enemies | Projectiles | Ammo min / max | Damage | Tower damage | New audio nodes | Correction m |
| ----- | ------- | -----: | ------: | ----------: | -------------: | -----: | -----------: | --------------: | -----------: |
| 1920  | 1       |      1 |       4 |           0 |         0 / 35 |    304 |          270 |           1,764 |            0 |
| 1920  | 4       |      4 |       3 |           2 |         0 / 36 |      0 |          438 |           2,471 |            0 |
| 1920  | 8       |      8 |       5 |           3 |         0 / 32 |    108 |        1,224 |           3,806 |            0 |
| 3840  | 1       |      1 |       4 |           0 |         0 / 35 |    304 |          270 |           1,791 |            0 |
| 3840  | 4       |      4 |       4 |           3 |         0 / 36 |    307 |          222 |           2,453 |            0 |
| 3840  | 8       |      8 |       7 |           4 |         0 / 32 |    620 |        1,120 |           3,474 |            0 |

## Delayed connections on loopback, 27 December 2026

On 27 December 2026 two authenticated Colyseus SDK clients completed four runs on the same Mac with Node.js v26.7.0, protocol 5 and content `8ba64980cd1ab23bed41`. All 1,800 guest movement inputs received cumulative acknowledgments. After each of the 16 movement sequences the predicted guest position and the leader's view both converged within 1 cm of the guest's authoritative position. The most delayed profile reached **465 ms p99 from input to acknowledgment**. Its largest single prediction correction was 0.653 m. Convergence after stopping leaves room for noticeable motion corrections during play.

Each profile ran once. Durations are in milliseconds. Three-value timing cells report p50 / p95 / p99 by nearest rank. SDK ping pools both clients. Input timing measures each guest command until the first received snapshot with at least that sequence number. This includes server movement scheduling and replication. Multiple inputs can share one acknowledgment. Snapshot gaps measure the time between guest public updates during each movement sequence.

| One-way target | Measured hold   | Pings | SDK ping        | Input to acknowledgment | Snapshot gap   |
| -------------- | --------------- | ----: | --------------- | ----------------------- | -------------- |
| 0              | 0 / 0 / 0       |   300 | 1 / 2 / 3       | 37 / 70 / 71            | 67 / 69 / 70   |
| 40 ± 12        | 41 / 52 / 53    |   282 | 83 / 99 / 101   | 138 / 172 / 186         | 67 / 85 / 97   |
| 90 ± 30        | 93 / 118 / 120  |   133 | 187 / 226 / 237 | 252 / 300 / 307         | 67 / 110 / 118 |
| 145 ± 60       | 155 / 201 / 205 |    85 | 305 / 368 / 408 | 388 / 452 / 465         | 65 / 141 / 162 |

Position correction is the distance between the local prediction and the server position after replaying unacknowledged inputs, before visual smoothing. Travel, detection and rejoin each have **one observation per profile**. Travel starts on the last yes vote and ends when both clients see the new mission. Detection starts at the forced socket close and ends when the guest disconnects and the leader sees the reserved seat. Rejoin also starts at the close and includes detection, a deliberate 350 ms pause, readmission, a fresh guest keyframe and both clients seeing connected seats. Polling adds up to about 33 ms per check under normal scheduling.

| One-way target ms | Corrections | Correction p95 / p99 / max m | Travel ms | Detection ms | Rejoin ms |
| ----------------- | ----------: | ---------------------------- | --------: | -----------: | --------: |
| 0                 |         231 | 0.000 / 0.267 / 0.613        |        68 |           68 |       548 |
| 40 ± 12           |         236 | 0.000 / 0.267 / 0.613        |       135 |           68 |       688 |
| 90 ± 30           |         254 | 0.000 / 0.613 / 0.613        |       237 |          135 |       980 |
| 145 ± 60          |         255 | 0.000 / 0.560 / 0.653        |       471 |          167 |      1211 |

Both players entered a private headquarters, declined one proposal, then unanimously traveled to a synchronized Campaign mission. A duplicate placement request produced one guest-owned tower. Both players readied up and entered combat. On reconnect the guest retained the mission, tower and seat, received fresh private state and resumed movement. Each profile recorded zero rejected inputs, zero estimated dropped server steps and three explicit baseline requests from the SDK fixture, one per admission including rejoin.

### Delay test method

The [delay scenario](../Performance.md#delayed-connections-on-loopback) used a built client and disposable local services. The integration runner starts a temporary game on a free loopback port and removes its database on exit. Each SDK admission opens a single-use loopback relay. It delays opaque TCP chunks in both directions using independent seeded uniform jitter, keeping delivery ordered. Consecutive chunks can queue behind a slower one. Operating-system scheduling and chunk boundaries vary across runs. The relay never logs payloads or changes system network settings.

The guest runs the production prediction, reconciliation and interpolation functions in Node. The harness supplies in-memory preferences and minimal DOM stubs during module initialization. It schedules inputs at 30 Hz and evaluates positions at 60 Hz. HTTP requests, including readmission, use direct loopback. This is a controlled WebSocket delay test. It does not measure browser rendering, display latency, geographic routing, packet loss, constrained bandwidth or actual internet conditions.

## Room timer pacing, 27 December 2026

The revised room timer schedules each 30 Hz mission step against a monotonic deadline. It waits until the deadline, runs at most five fixed steps after a stall and counts any excess missed intervals in `dropped`. The simulation never takes a variable-length step. Replication remains on alternating steps. Colyseus manages its own room clock.

The [timer comparison](../Performance.md#room-timer-pacing) ran the previous Colyseus fixed timer and the new timer side by side for one minute. On the M3 Pro with Node.js v26.7.0, each loop recorded 1,799 steps and 900 scheduled replication opportunities. Times below are gaps in milliseconds between callbacks.

| Timer and event      | Minimum |    p50 |    p95 |    p99 | Maximum |
| -------------------- | ------: | -----: | -----: | -----: | ------: |
| Previous step        |   0.001 | 33.139 | 34.136 | 34.503 |  41.401 |
| Current step         |  26.814 | 33.116 | 34.266 | 35.280 |  40.192 |
| Previous replication |  34.305 | 66.747 | 67.863 | 68.691 |  74.227 |
| Current replication  |  63.887 | 66.696 | 67.872 | 68.413 |  69.808 |

The previous timer delivered two step intervals under 16.67 ms. The current timer delivered zero and skipped zero steps. The largest change was in the extremes of the distribution. Median and p95 replication gaps were similar and step p99 rose by 0.777 ms. Timer phase and competing work affect these numbers. A separate 25-second probe of the previous timer recorded 132 sub-17 ms gaps across 748 callbacks. The one-minute comparison measures empty loops on the same event loop, without a running match, rendering or network delivery. It isolates scheduling behavior from display smoothness.

### Connection checks after the timing change

The two-seat loopback scenario ran again with protocol 5, content `3f293ee9f379f54d509e` and the new timer. The server acknowledged all 1,800 guest inputs and reported zero rejected inputs and zero dropped steps. All 16 movement sequences converged within 1 cm. The table gives p50 / p95 / p99 timing in milliseconds. Each profile included one forced reconnect with a 350 ms pause.

| One-way target ms | Input to acknowledgment | Snapshot gap   | Correction p99 / max m | Rejoin ms |
| ----------------- | ----------------------- | -------------- | ---------------------- | --------: |
| 0                 | 35 / 67 / 69            | 67 / 68 / 69   | 0.000 / 0.316          |       563 |
| 40 ± 12           | 136 / 163 / 169         | 67 / 83 / 89   | 0.613 / 0.613          |       702 |
| 90 ± 30           | 243 / 284 / 294         | 68 / 104 / 114 | 0.327 / 0.613          |       954 |
| 145 ± 60          | 392 / 451 / 472         | 70 / 131 / 164 | 0.327 / 0.653          |     1,327 |

These are individual runs with varying network delays and input phases. The SDK test verifies authoritative reconciliation. It supplies no fractional render step, so it cannot assess the browser's new between-step presentation.

## Motion at display refresh

Recorded in `42b6b3b` on 27 December 2026.

In a 1280 × 720 WebGPU headquarters session the browser delivered roughly 60 frames a second, yet the scenery visibly stepped while the player moved. The camera used a new local position only once per 30 Hz input. Frame durations alone missed the problem.

The revised local prediction integrates a copy of the body with the same movement and collision code, then samples the fraction of the tick left on the display clock. The browser never commits this extra sample to the input queue. A launch, jump, dodge, teleport or contact with a wall still resolves on the authoritative fixed step. Camera, avatar, world labels and minimap see the same pose. Other players, enemies and projectiles use a four-tick buffer indexed by simulation time. A late delivery can move the clock gradually, with a reset after a long suspension.

| Chrome run                                               | Walk steps observed | Same position as previous frame | Sprint steps observed | Same position as previous frame | p95 frame interval |
| -------------------------------------------------------- | ------------------: | ------------------------------: | --------------------: | ------------------------------: | -----------------: |
| Fixed-step display                                       |                  62 |                              31 |                    61 |                              31 |            16.7 ms |
| Fractional pose, first comparison                        |                  62 |                               0 |                    61 |                               0 |            16.7 ms |
| Fractional pose, server timer and background mesh builds |                  61 |                               0 |                    62 |                               0 |            16.7 ms |

The [motion scenario](../Performance.md#motion-at-display-refresh) tracked the rendered minimap arrow in the same frame used by the 3D camera as the player crossed an open courtyard. After 220 ms of acceleration it measured repeated positions and speed variation over 1.04 seconds per direction. These are brief steady-state samples. They do not measure display scanout, input hardware or every route.

## Environment and camera pass

Recorded in `8eaeaec` on 27 December 2026.

The isolated WebGPU viewer on Chrome and Apple Metal 3 recorded 180 frames per scene at 1440 × 900. The two captures of each scene compared the original shoreline with the updated materials, lighting, regional props and camera. Each run averaged 60 fps with no recorded stalls. The revision was `0b6156bbcd56f7d16d7b`, before the final 0.65 m Emberfall pad clearance adjustment. The camera and material changes overlapped on a shared machine, so these numbers measure the combined changes.

| Fixture                  | p95 frame interval before → after (ms) | Draws before → after | Geometry before → after (MB) |
| ------------------------ | -------------------------------------: | -------------------: | ---------------------------: |
| Emberfall bridge         |                            18.0 → 18.2 |              45 → 45 |                27.43 → 27.72 |
| Emberfall bridge, low    |                            18.3 → 17.9 |              45 → 45 |                13.45 → 13.61 |
| Emberfall stairs         |                            17.9 → 18.0 |              44 → 44 |                27.42 → 27.71 |
| Emberfall boss and crowd |                            18.3 → 17.9 |            209 → 209 |                46.01 → 46.30 |
| Frostveil crossing       |                            17.9 → 17.9 |              55 → 55 |                26.62 → 26.59 |
| Ashen Foundry crossing   |                            18.2 → 17.9 |              46 → 47 |                23.18 → 23.39 |
| Galehook Isles crossing  |                            17.7 → 17.9 |              49 → 49 |                24.13 → 24.49 |

The extra Foundry draw keeps coolant translucent over the lane. [Mission environments](../Environment.md) explains the fixtures and shows the corrected approach. The captures isolate the renderer. The separate browser benchmark includes a live server and HUD.
