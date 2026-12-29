# Starter balance

## Difficulty and the opening assault

**Higher difficulties send more troops from more directions.** On Emberfall Keep, the Apocalypse opening grew from 49 troops to 294. A level 85 Engineer who built and fought on seed 256 defeated 2,150 enemies, up from 365. The maximum number seen at once rose from 20 to 95. This clear took 692 simulated seconds instead of 677, including post-match collection. Its remaining Heartstone health went from 1,200 of 1,200 to 393 of 600. XP changed from 1,954 to 1,942 and gold from 1,463 to 1,455.

These [solo trials](../tests/sim.difficulty.ts) pair the same three level and seed combinations on every rank. Each build played 49 runs on 29 December 2026 on Linux x64 and Node.js 24.22.3. The starting revision was `6fe5748`, shared content `112ae58afc6ea4f83a24`. The updated simulation used shared content `484a9bd589798b0a5e0a`. Both used the same deterministic pilots with the collection and readiness behavior of their respective builds. The earlier Heartstone always started at 1,200 HP.

| Difficulty | Opening before | Opening now | HP now | Peak before | Peak now | Active wins before | Active wins now | Builder wins now |
| ---------- | -------------: | ----------: | -----: | ----------: | -------: | -----------------: | --------------: | ---------------: |
| Normal     |             49 |         123 |   1200 |          16 |       36 |                3/3 |             3/3 |              3/3 |
| Hard       |             49 |         147 |   1080 |          19 |       41 |                3/3 |             3/3 |              3/3 |
| Nightmare  |             49 |         174 |    960 |          19 |       46 |                3/3 |             3/3 |              3/3 |
| Inferno    |             49 |         206 |    840 |          19 |       60 |                3/3 |             3/3 |              0/3 |
| Chaos      |             49 |         245 |    720 |          20 |       68 |                3/3 |             3/3 |              0/3 |
| Apocalypse |             49 |         294 |    600 |          20 |       95 |                3/3 |             2/3 |              0/3 |
| Rift 1     |             49 |         343 |    540 |          20 |       93 |                1/3 |             0/3 |              0/3 |

The active Engineer used mortars and bolt turrets, repaired and upgraded between waves and aimed at attackers near the stone. The builder used the same construction plan without attacking. Both used the default test deck at level 50, 85 or 55 on seeds 42, 256 and 1789 respectively, with no added gear. Peak counts are maxima across the three active runs, sampled every four ticks. The builder won all nine Normal through Nightmare runs and lost the twelve higher ones in both builds. A separate idle control lost all seven ranks on both builds. Results are specific to these builds and strategies.

Run `node --import tsx tests/sim.difficulty.ts` from the checkout root to reproduce the 49 trials. Copy that script to the same location in the baseline checkout for the earlier run. For the equipped and unattended checks use `node --import tsx tests/sim.difficulty.ts --geared`. See [wave scaling](Simulation.md#wave-density) for the shared forecast and [the performance guide](Performance.md#five-wave-density-benchmark) for the timed eight-seat trial.

## Denser waves on Normal

**Guard the Heartstone and spread damage across the approaching pack.** In Emberfall Keep, 17 of 18 fresh level-one heroes won with the original Guard plan. The Reaper lost the fourth wave on seed 256. Placing Spectral blades between Grave gate and Soul lantern in the build order gave the Reaper three wins with 57–73% Heartstone health. No character stats or equipment changed for that follow-up.

These solo [simulation trials](../tests/sim.balance.ts) ran on 29 December 2026 using Node 24.22.3 and shared revision `2aa6f664a5b543fd1a19`. Each class played seeds 42, 256 and 1789 on Normal. The driver readied immediately, aimed at threats near the stone, picked up nearby gear between waves and sought boss gear after victory. The table shows ranges across wins only.

| Hero      | Wins | Seconds | Heartstone | Floor drops | Secured items |
| --------- | ---: | ------: | ---------: | ----------: | ------------: |
| Vanguard  |  3/3 | 673–686 |    99–100% |        3–13 |           2–4 |
| Arcanist  |  3/3 | 662–678 |       100% |        9–21 |             2 |
| Engineer  |  3/3 | 638–665 |       100% |        9–17 |             2 |
| Huntress  |  3/3 | 643–663 |       100% |         8–9 |             2 |
| Reaper    |  2/3 | 685–694 |     48–71% |        8–11 |             2 |
| Alchemist |  3/3 | 676–681 |    94–100% |        7–12 |           2–3 |

Every win earned 569 XP and reached level 5, matching the [earlier Guard results](#campaign). The 17 wins produced 178 distinct private drops visible at the start of preparation or post-match collection. The driver picked up 21 of them. The 17 victory grants brought the secured total to 38. Players can use the collection window to gather more. The failed run retained 289 XP and reached level 3.

The [density tests](../tests/sim.density.test.ts) also check every rank with a controlled probability sweep. Scaling up the equivalent of 500 ordinary kills preserved 500 base gold, 40 essence and 13 equipment rolls. The same test with elites preserved 2,500 base gold, 40 essence and 55 rolls. Boss credit is unchanged. See [measured pack counts and timings](history/Performance.md).

```sh
node --import tsx tests/sim.balance.ts guard --rows
node --import tsx tests/sim.balance.ts guard 4 --slots=2,3,1 --rows
```

## Earlier trials

The remaining results predate the denser waves and manual floor collection. They provide a baseline for the same policies.

**Protect the Heartstone as enemies enter the keep.** All six starting classes cleared the expanded Emberfall Keep on each of three seeds with this strategy. The Huntress lost two runs in the last wave when she chased nearby enemies. Keeping her aim on threats near the stone let her defend it while her traps covered the ground approaches.

The Emberfall results describe 168 deterministic solo trials on 28 December 2026. A [separate comparison](#indoor-siege) covers 72 trials in the four smaller rooms. Each run starts with a fresh level-one hero on Normal. The trials exercise missions directly, so they can measure starting gear in later activities. [Campaign wins unlock the outdoor activities](Players.md#choosing-a-mission). All four indoor rooms are available to new heroes.

## Campaign

Each cell gives the number of wins out of three. Parentheses list the wave of each loss in seed order. **Full kit** uses the original policy. Vanguard, Reaper and Alchemist defend the objective. Other heroes target enemies nearest to themselves. **Guard** uses the same equipment, placements and casts but prioritizes the enemy closest to the Heartstone for every class. The policies intentionally overlap for the three original guards.

| Hero      |  Tower only | Weapon only | Towers and casts |  Full kit |     Guard |
| --------- | ----------: | ----------: | ---------------: | --------: | --------: |
| Vanguard  |           3 | 0 (5, 5, 5) |                3 |         3 |         3 |
| Arcanist  |    1 (4, 4) |           3 |            2 (4) |         3 |         3 |
| Engineer  |           3 | 0 (5, 5, 5) |                3 |         3 |         3 |
| Huntress  | 0 (3, 3, 3) |           3 |      0 (3, 3, 4) |  1 (5, 5) |         3 |
| Reaper    | 0 (4, 4, 4) | 0 (5, 5, 5) |      0 (5, 5, 4) |         3 |         3 |
| Alchemist | 0 (3, 1, 3) | 0 (5, 5, 5) |      0 (4, 3, 4) |         3 |         3 |
| **Total** |    **7/18** |    **6/18** |         **8/18** | **16/18** | **18/18** |

All twelve weapon-only losses occurred in wave five. Two Engineers killed the boss and still lost the defense. Check the other gates during the boss fight.

All 18 guard wins took 631–704 simulated seconds. Each earned 569 XP and reached level 5. The table gives mean damage shares and final Heartstone health, total downs, and the range of secured equipment rolls across the three seeds. Hero damage includes abilities. The builder attempts the listed defenses in order around the Heartstone.

| Hero      |                           Defense order | Seconds | Hero / tower | Heartstone | Downs | Drops |
| --------- | --------------------------------------: | ------: | -----------: | ---------: | ----: | ----: |
| Vanguard  |   Siege cannon, iron wall, spike trench | 659–680 |      32 / 68 |        88% |     0 |  9–14 |
| Arcanist  | Lightning spire, frost aura, prism beam | 660–691 |      69 / 31 |        83% |     1 |  7–18 |
| Engineer  |                     Bolt turret, mortar | 639–656 |      73 / 27 |        96% |     0 | 11–16 |
| Huntress  |                         Ballista, snare | 631–647 |      78 / 22 |        86% |     0 |  5–14 |
| Reaper    |                Grave gate, soul lantern | 668–704 |      84 / 16 |        66% |     2 |  9–12 |
| Alchemist |   Flame jet, poison vent, volatile mine | 673–683 |       92 / 8 |        83% |     0 |  8–15 |

## Other activities

The **Cinder Marshal** hunt took 286–327 simulated seconds. All 18 wins earned 308 XP and reached level 3. In the remaining columns a success means extracting during preparation at the start of the indicated wave. Survival uses weapons only. Its melee sweep variation circles the courtyard, dodges and uses alternate fire. The two melee classes went from zero successful extractions to six with that change.

| Hero      | Hunt wins | Hunt seconds | Survival | Melee sweep | Rift at wave 7 | Rift at wave 12 |
| --------- | --------: | -----------: | -------: | ----------: | -------------: | --------------: |
| Vanguard  |       3/3 |      312–327 |      0/3 |         3/3 |            3/3 |             3/3 |
| Arcanist  |       3/3 |      301–313 |      3/3 |           — |            3/3 |             3/3 |
| Engineer  |       3/3 |      300–314 |      3/3 |           — |            3/3 |             3/3 |
| Huntress  |       3/3 |      286–306 |      3/3 |           — |            3/3 |             0/3 |
| Reaper    |       3/3 |      307–319 |      0/3 |         3/3 |            3/3 |             0/3 |
| Alchemist |       3/3 |      310–318 |      3/3 |           — |            3/3 |             1/3 |

Every successful wave-seven extraction awarded 364 XP and reached level 4. Survival secured 3–11 equipment rolls with standard ranged attacks and 5–9 with melee sweeps. Endless Rift secured 4–10 rolls.

### Staying through wave eleven

Ten of 18 longer Endless Rift attempts extracted. The ten successes lasted 701–839 simulated seconds and banked 831 XP, level 6 and 13–21 equipment rolls each. Of eight defeats, six retained 298 XP after the first checkpoint and two retained 732 XP after the second. The table includes every attempt. Lost drops and downs are totals.

| Hero      | Extracted | Boss credit / seen | Seconds | Secured drops | Lost drops | Downs |
| --------- | --------: | -----------------: | ------: | ------------: | ---------: | ----: |
| Vanguard  |       3/3 |                6/6 | 774–823 |         14–19 |          0 |     4 |
| Arcanist  |       3/3 |                6/6 | 788–839 |         15–17 |          0 |    15 |
| Engineer  |       3/3 |                6/6 | 701–742 |         13–21 |          0 |     0 |
| Huntress  |       0/3 |                4/4 | 485–743 |          6–11 |         16 |     0 |
| Reaper    |       0/3 |                3/4 | 623–711 |           4–6 |         20 |     3 |
| Alchemist |       1/3 |                5/6 | 687–820 |          9–16 |          7 |     3 |

## Indoor siege

Six starting classes fought four [indoor battles](Players.md#indoor-siege) on each of the same three seeds. These 72 solo trials used fresh level-one profiles on Normal, no modifiers and the full kit strategy. The Vanguard, Reaper and Alchemist targeted attackers closest to the Heartstone. The other classes targeted the foe closest to the hero. All used their own defenses and weapons. The driver readied immediately and left the room switch at its starting position.

| Room              |  Wins | Boss credits | Seconds | Final Heartstone health | Secured drops | Downs |
| ----------------- | ----: | -----------: | ------: | ----------------------: | ------------: | ----: |
| Crown Hall        | 18/18 |           18 | 244–275 |                 95–100% |          2–13 |    13 |
| Briar Cloister    | 18/18 |           18 | 240–266 |                    100% |          2–11 |    10 |
| Tidewheel Cistern | 16/18 |           16 | 120–264 |                   0–98% |          0–11 |     2 |
| Prism Crypt       | 18/18 |           18 | 246–272 |                    100% |          3–10 |    27 |

The table includes losses, reports the weaker Heartstone in Prism Crypt and sums downs over all 18 trials in a room.

The Reaper lost in Tidewheel Cistern on wave two with seed 256 and wave four with seed 1789. In three follow-up runs, the Reaper targeted the nearest foe and added Spectral blades after Grave gate and Soul lantern. That strategy cleared the Cistern on all three seeds with 68–79% Heartstone health.

These are simulated fights with accurate targeting. A player's time also includes planning, building and recovery between waves.

Run the four rooms with `node --import tsx tests/sim.balance.ts indoor`. To inspect one class and seed, use `node --import tsx tests/sim.balance.ts indoor 2 256 --rows`. This batch ran on 29 December 2026 using shared revision `8af5eb50e1cfa8dc648d`, Node 24.22.3 and Linux with a four-CPU quota. The default comparison still uses Emberfall Keep.

## Reproduce

Run from the repository root with dependencies installed. The first command prints a compact comparison. The second prints one JSON record per run.

```sh
node --import tsx tests/sim.balance.ts
node --import tsx tests/sim.balance.ts --rows
node --import tsx tests/sim.balance.ts hybrid 2 42
node --import tsx tests/sim.balance.ts guard 3 --rows
node --import tsx tests/sim.balance.ts sweep '*' 42 --rows
node --import tsx tests/sim.balance.ts deep --rows
node --import tsx --test --test-name-pattern='both melee' tests/sim.runs.test.ts
```

The measured revision for Emberfall was `347f7fd799ad742313d2` on Node v26.7.0. All runs settled within the 1,450-second simulation limit. The [balance harness](../tests/sim.balance.ts) uses Normal difficulty on Emberfall Keep with no modifiers. Nine strategies × six classes × three seeds (42, 256, 1789) give 162 runs. Six additional melee sweep runs complete the 168. It initializes Rapier, uses the public Mission API, checks receipts against private secured totals and applies rewards through ordinary progression.

The [driver](../tests/sim.fixture.ts) submits input every four server ticks. It attempts placements within six metres along each axis of the objective, then repairs and upgrades in preparation. Combat input uses the first weapon, the staff beam for weapon-only Arcanists and automatic casts when available. `support` skips weapon fire. `build` skips all combat input. The driver knows exact target coordinates and votes ready immediately. Timing reflects simulated combat, rounded up to whole seconds. The tests omit network latency, input errors, player judgment and social coordination.
