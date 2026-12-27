# Replication checks

The server runs the simulation at 30 ticks per second. It publishes every second tick over an ordered Colyseus room connection. A client gets a public snapshot and its own private state. Private rolls, protection choices, conversations and account rewards stay out of public frames.

## Packet behavior

| Key | Payload                         | Consumer behavior                                                                      |
| --- | ------------------------------- | -------------------------------------------------------------------------------------- |
| `s` | Full public snapshot            | Replace the public baseline.                                                           |
| `d` | Public delta with a source tick | Apply only when the stored tick matches. Request a fresh baseline on mismatch.         |
| `p` | Full private state              | Replace this player's private baseline.                                                |
| `q` | Private delta                   | Apply to that player's last private state. An unchanged private state needs no packet. |

The server sends both baselines to new and reconnected clients, on resynchronization, every 300 ticks, at a map change and at the final result. Public updates can share the same encoded packet across recipients. Every private comparison uses the last delivered state for that recipient. A private delta has no tick of its own and depends on ordered delivery.

An edit can replace or delete a field, update a subtree, resize a list, or map new entity positions to old positions. Loot on the ground uses the nested roll ID. Other keyed lists use each entry's ID. Retained objects keep their identity for interpolation. Changed objects are copied. MessagePack carries an explicit `undefined` as `null`, while a field deletion removes the key.

## Reproduce

Run these commands from the repository root with dependencies installed.

```sh
node --import tsx --test tests/patch.test.ts
node --import tsx tests/patch.bench.ts 30
node --import tsx tests/sim.bench.ts 120
```

The seven replication tests compare decoded deltas with independent, fully encoded and decoded snapshots. They cover immutable baselines, out-of-order ticks, nested object reuse, deletions, roster changes, eight full four-hero decks, a 96-item receipt window, eligible trading partners after a player leaves, and private conversations including NPC zero. A seeded test applies 150 consecutive entity edits. A combat replay reconstructs 120 consecutive public updates and each connected player's private stream through a reconnect.

## Payload and patch processing

Measured on 27 December 2026 on an Apple M3 Pro, macOS arm64, Node 26.7.0. The game content revision was `24ccfde395a2218c34d1`. Each scene used two seconds of warmup and 450 measured updates over 30 seconds of simulated play. Each player had four heroes created through progression, with equipment and appearance. The fixture replenished enemies, kept objectives alive, issued moves, attacks and casts, seeded drops, banked rewards and reconnected one player in multiplayer scenes.

The **Full** column measures sending complete public and private states at 15 Hz using exactly the same snapshots. **Sent** includes regular keyframes and the reconnect cost. Rates are KiB/s per viewer, averaged across the configured seats and measured time. **Peak** is the largest combined public and private update for one viewer, in KiB. Values are independently rounded.

| Players | Enemies | Initial receipts per player |   Full | Public | Private |  Sent | Saved |  Peak |
| ------: | ------: | --------------------------: | -----: | -----: | ------: | ----: | ----: | ----: |
|       1 |      25 |                           0 |  164.0 |   23.0 |     0.5 |  23.5 | 85.7% |  13.6 |
|       4 |     100 |                           0 |  526.3 |   75.0 |     0.7 |  75.7 | 85.6% |  41.9 |
|       8 |     100 |                           0 |  714.5 |   96.6 |     0.9 |  97.6 | 86.3% |  64.7 |
|       8 |     200 |                           0 | 1016.4 |  150.0 |     0.9 | 150.9 | 85.2% |  76.6 |
|       8 |     200 |                          96 | 1541.4 |  149.7 |     4.6 | 154.3 | 90.0% | 113.2 |

At eight players and 200 enemies with 96 prior receipts per player, preparing and encoding the public and all private updates took 0.764 / 0.975 / 1.445 ms at p50 / p95 / p99. One observer decoded and applied both streams in 0.195 / 0.291 / 0.576 ms. In that run, 78.8% of player updates required no private payload. These timers exclude the simulation, snapshot copying and computation of the full-frame comparison.

## Simulation stress run

A separate run on the same host used game content revision `a80a9b31e7ea48b9f74f`. Each of twelve scenes ran for 120 simulated seconds after two seconds of warmup. This workload used level-50 four-hero decks, dense projectile chains, active towers, repeated action commands and roster reconnects. Towers were repaired and heroes protected by the fixture to keep the workload active. Time per tick includes the simulation, input processing, horde replenishment and, every other tick, snapshot copying and MessagePack encoding.

| Players | Target enemies | Towers | p50 ms | p95 ms | p99 ms | Ticks over 33.3 ms | KiB/s per viewer |
| ------: | -------------: | -----: | -----: | -----: | -----: | -----------------: | ---------------: |
|       1 |             25 |      7 |  0.215 |  0.417 |  0.756 |                  0 |               28 |
|       1 |             50 |      7 |  0.261 |  0.426 |  0.519 |                  0 |               47 |
|       1 |            100 |      7 |  0.491 |  0.744 |  0.894 |                  0 |               74 |
|       1 |            200 |      7 |  0.747 |  1.181 |  1.350 |                  0 |              128 |
|       4 |             25 |     14 |  0.287 |  0.625 |  0.754 |                  0 |               70 |
|       4 |             50 |     14 |  0.430 |  0.808 |  0.933 |                  0 |               97 |
|       4 |            100 |     14 |  0.711 |  1.150 |  1.312 |                  0 |              127 |
|       4 |            200 |     14 |  1.209 |  2.110 |  3.680 |                  0 |              176 |
|       8 |             25 |     24 |  0.697 |  1.230 |  1.767 |                  0 |              126 |
|       8 |             50 |     24 |  0.845 |  1.442 |  1.878 |                  0 |              153 |
|       8 |            100 |     24 |  1.141 |  1.859 |  3.080 |                  0 |              183 |
|       8 |            200 |     24 |  1.982 |  4.650 |  7.090 |                  1 |              219 |

One of 43,200 measured ticks crossed the 30 Hz budget. At eight viewers and 200 enemies, the average combined outbound payload was about 1.71 MiB/s for that room. Leave capacity for larger keyframes and traffic outside these streams.

Both benchmarks run in one Node process. The bandwidth figures count encoded simulation payload only. WebSocket and TLS overhead, database and authentication work, voice, social messages, browser rendering, network latency and packet scheduling require separate measurements. These results describe the tested workloads and host. They do not establish production room capacity or client frame rates.
