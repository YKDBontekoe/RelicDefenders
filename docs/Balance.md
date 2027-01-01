# Combat and economy balance

## Combat baseline after separating random streams

These 168 trials ran on 29 December 2026 on Linux x64 and Node 24.22.3. They use the denser waves and manual pickups on main at `30d8f96`, with the stream and identity split at shared revision `cb981d830e2dd64b92c4`. Equipment density, gold and odds were still at their previous values. The [driver](../tests/sim.fixture.ts) used fresh characters on Normal, three seeds (42, 256, 1789) and the original [pilot policies](../tests/sim.balance.ts). Reproduce the matrix with `node --import tsx tests/sim.balance.ts --rows` at that revision.

Cells give successful clears or planned extractions out of three. A dash means the melee-only policy does not apply.

| Hero      | hybrid | guard | build | gun | support | hunt | survive | rift | sweep | deep |
| --------- | -----: | ----: | ----: | --: | ------: | ---: | ------: | ---: | ----: | ---: |
| Vanguard  |      3 |     3 |     2 |   0 |       3 |    3 |       0 |    3 |     3 |    3 |
| Arcanist  |      3 |     3 |     3 |   3 |       3 |    3 |       3 |    3 |     — |    3 |
| Engineer  |      3 |     3 |     3 |   1 |       3 |    3 |       3 |    3 |     — |    3 |
| Huntress  |      0 |     3 |     0 |   1 |       0 |    3 |       3 |    1 |     — |    0 |
| Reaper    |      3 |     3 |     0 |   0 |       2 |    3 |       0 |    3 |     3 |    0 |
| Alchemist |      3 |     3 |     0 |   0 |       0 |    3 |       3 |    1 |     — |    1 |

Times, floor sightings and banked items below are means for successful runs only. Floor sightings count distinct items at the start of preparation or the collection window. The pilot approaches boss gear and picks up nearby drops. An item in view is not necessarily collected.

| Policy  | Successes | Combat seconds | Floor sightings | Secured |
| ------- | --------: | -------------: | --------------: | ------: |
| hybrid  |     15/18 |          684.1 |            11.3 |     2.5 |
| guard   |     18/18 |          675.2 |            11.3 |     2.3 |
| build   |      8/18 |          701.9 |            12.0 |     2.2 |
| gun     |      5/18 |          688.6 |            11.2 |     2.2 |
| support |     11/18 |          692.5 |            10.9 |     2.5 |
| hunt    |     18/18 |          316.3 |             6.6 |     2.1 |
| survive |     12/18 |          425.3 |             9.0 |     1.9 |
| rift    |     14/18 |          407.4 |             8.8 |     1.8 |
| sweep   |       6/6 |          581.2 |             9.0 |     4.8 |
| deep    |     10/18 |          847.3 |            17.1 |     3.8 |

The [replay check](../tests/sim.streams.test.ts) hashes the full public view at every step with pickups disabled. With zero, one and five copies per drop, the solo Indoor siege finished at tick 7,709 with the same digest (`ceccf1df2913`). Four players finished at tick 7,541 (`ce6e515f0a5d`) under all three settings. Each live Daily attempt also received a separate private reward source.

## Economy calibration before UI work

The first price pilot paid only 1,694 gold per hour to a new Normal hero. On Apocalypse selling all surplus Rares and Epics paid 23,941. The following tuning pass used 100,000 rolls per scenario over three Emberfall Keep fights in each difficulty and party size. Wave budgets now reward completion, with a small kill component. The sale share stays at 20% through Epic. Normal gives 3.85% per standard kill credit to keep the lower tail near 35 items. The other ranks start at 3.5%. The rank multiplier and party divisor apply after troop credit.

| Solo       | Items mean | Median | P10 | P90 | Rare+ | Max Keen Eye | Gold/h | Sell all/h |
| ---------- | ---------: | -----: | --: | --: | ----: | -----------: | -----: | ---------: |
| Normal     |       40.0 |     40 |  35 |  45 | 21.3% |        22.1% |  3,013 |      3,973 |
| Hard       |       49.8 |     50 |  44 |  56 | 28.1% |        30.7% |  4,947 |      7,057 |
| Nightmare  |       62.2 |     62 |  56 |  69 | 35.2% |        39.1% |  7,910 |     11,428 |
| Inferno    |       79.6 |     79 |  72 |  88 | 43.3% |        48.1% | 11,421 |     17,231 |
| Chaos      |      100.7 |    101 |  92 | 110 | 53.7% |        59.1% | 16,974 |     26,715 |
| Apocalypse |      109.0 |    109 |  99 | 119 | 61.3% |        66.6% | 18,260 |     30,467 |
| Rift 1     |      114.8 |    115 | 104 | 125 | 61.3% |        66.6% | 18,883 |     31,752 |

Item counts assume Gold chests, full collection and a rescued carrier. Rare+ excludes the separate signature roll. Guaranteed floors explain why Keen Eye's 25% chance of a second roll adds less than five points on Normal. A guaranteed Rare can improve to Epic but already counts as Rare+. Gold uses the recorded grades with Keen Eye at levels 1, 20, 40, 65, 85, 100 and 100. The model protects possible upgrades and keeps Legendary and higher. It automatically salvages other Commons and Uncommons and allocates half of remaining gear to crafting and half to sales. Sell all is a separate stress estimate that also liquidates upgrades and high tiers, disables automatic salvage and charges decision time for every item. The simulator never sells signatures.

## Campaign progression after tuning

On 29 December 2026 the [mission recorder](../tests/economy/record.ts) produced 531 combat traces on Linux x64 and Node 24.22.3. The [roll model](../tests/economy/model.ts) replays each scenario 100,000 times. It samples equipment at a fixed hero level on the same recorded battles. A level 1 result for Apocalypse describes reward scaling on a successful run, without implying a new player could win it. Identical successful and all-Gold traces reuse the same samples.

The second pass corrected a low-level inversion between Chaos and Apocalypse. The Legendary step now costs 2,150 gold. At 1,500, a Hard player could ascend from Common in 28.5 minutes. With the new step that chain costs 2,450 gold and takes 30.2 minutes. These tables use successful solo Campaign runs with Keen Eye at the reference levels above. Each cell gives **mean / median / P10 / P90**.

### Income

Gold per hour includes one reforge per run when affordable. Gross combines mission awards with sales. Net deducts the reforge. The model budgets 40 seconds per transition, 20 per preparation, 0.85 per item for collection, 1.5 per manual decision and six per bulk action. These assumptions are estimates.

| Difficulty |                           mission |                           sold |                             gross |                     spent |                               net |
| ---------- | --------------------------------: | -----------------------------: | --------------------------------: | ------------------------: | --------------------------------: |
| Normal     |     3,013 / 3,014 / 2,969 / 3,057 |                  0 / 0 / 0 / 0 |     3,013 / 3,014 / 2,969 / 3,057 |   84 / 84.1 / 82.8 / 85.3 |     2,929 / 2,930 / 2,886 / 2,971 |
| Hard       |     4,945 / 4,957 / 4,854 / 5,021 |               2.08 / 0 / 0 / 0 |     4,947 / 4,959 / 4,857 / 5,022 | 84.1 / 84.3 / 82.5 / 85.4 |     4,863 / 4,875 / 4,775 / 4,937 |
| Nightmare  |     6,970 / 6,979 / 6,804 / 7,128 |        940 / 932 / 602 / 1,302 |     7,911 / 7,903 / 7,549 / 8,283 | 81.3 / 81.4 / 79.4 / 83.2 |     7,829 / 7,821 / 7,468 / 8,201 |
| Inferno    |     8,298 / 8,298 / 8,166 / 8,427 |  3,120 / 3,085 / 2,192 / 4,090 | 11,417 / 11,384 / 10,536 / 12,337 |   77.9 / 78 / 76.7 / 79.2 | 11,339 / 11,306 / 10,458 / 12,260 |
| Chaos      | 10,560 / 10,560 / 10,360 / 10,762 |  6,037 / 6,000 / 4,611 / 7,510 | 16,597 / 16,559 / 15,237 / 17,997 |   74 / 73.9 / 72.5 / 75.4 | 16,523 / 16,486 / 15,163 / 17,923 |
| Apocalypse | 11,105 / 11,104 / 10,882 / 11,331 |  7,719 / 7,685 / 6,071 / 9,415 | 18,825 / 18,790 / 17,251 / 20,438 | 71.3 / 71.3 / 69.9 / 72.8 | 18,753 / 18,719 / 17,179 / 20,367 |
| Rift 1     | 11,569 / 11,568 / 11,321 / 11,819 | 8,355 / 8,316 / 6,626 / 10,144 | 19,924 / 19,887 / 18,286 / 21,626 | 70.4 / 70.4 / 68.9 / 71.9 | 19,854 / 19,816 / 18,215 / 21,556 |

### Hours to the first item and all 16 positions

The [time model](../tests/economy/hours.ts) uses exact-tier finds per hour and a Poisson arrival model. It redirects slot focus to the category with the most empty positions after each find. Purchases sample level 1 display case prices across slots at mean net income. Ascension starts from Common without a room discount. The slowest of gold, materials, crystals and shards sets the time at mean and median pace and at the two tail paces. These are resource budgets. They exclude travel between vendors, waiting for a particular roll, and the cost of levelling the item afterward.

| Difficulty |      Tier |                         Find |                       Buy |                    Ascend |                 Find set |                   Buy set |                Ascend set |
| ---------- | --------: | ---------------------------: | ------------------------: | ------------------------: | -----------------------: | ------------------------: | ------------------------: |
| Normal     | Legendary | 0.89 / 0.62 / 0.09251 / 2.05 | 0.94 / 0.94 / 0.83 / 1.05 | 0.84 / 0.84 / 0.82 / 0.85 |    18 / 17.6 / 12.4 / 24 |     15 / 15 / 14.6 / 15.4 | 13.4 / 13.4 / 13.2 / 13.6 |
| Hard       | Legendary | 0.44 / 0.31 / 0.04573 / 1.02 |  0.57 / 0.57 / 0.5 / 0.63 |    0.5 / 0.5 / 0.5 / 0.51 | 8.88 / 8.7 / 6.15 / 11.9 |  9.05 / 9.05 / 8.81 / 9.3 | 8.06 / 8.04 / 7.94 / 8.21 |
| Nightmare  |    Mythic |    1.83 / 1.27 / 0.19 / 4.21 |  2.87 / 2.86 / 2.55 / 3.2 |    2.1 / 2.1 / 2.01 / 2.2 |  36.8 / 36 / 25.5 / 49.1 | 45.9 / 45.9 / 44.7 / 47.2 | 33.6 / 33.7 / 32.1 / 35.2 |
| Inferno    | Ascendant |       8.64 / 6 / 0.89 / 19.9 |  7.6 / 7.56 / 6.75 / 8.52 | 5.86 / 5.88 / 5.42 / 6.35 |    174 / 170 / 120 / 232 |     122 / 122 / 118 / 125 |    93.8 / 94 / 86.7 / 102 |
| Apocalypse |    Divine |        27.4 / 19 / 2.84 / 63 |     17 / 17 / 14.9 / 19.2 | 13.1 / 13.2 / 12.1 / 14.3 |    552 / 540 / 382 / 736 |     272 / 272 / 263 / 280 |     210 / 211 / 194 / 230 |
| Rift 1     |    Divine |      29.1 / 20.2 / 3.02 / 67 |   16.1 / 16 / 14.1 / 18.1 | 12.4 / 12.4 / 11.4 / 13.5 |    586 / 573 / 405 / 782 |     257 / 257 / 249 / 265 |     199 / 199 / 183 / 216 |

### Reproduction

Run these commands from the repository root with a fresh `.artifacts/economy` output directory. The report validates coverage, compares earnings at fixed levels and writes `balance.csv`, `hours.csv`, `tables.md` and `audit.txt` there. The CSVs contain the four statistics for every measured combination of mode, seats, rank, outcome, level and Sense. A missing rate or an unreachable purchase appears as `NA` in the time estimates.

```sh
for i in 0 1 2; do node --import tsx tests/sim.economy.ts --record "$i" 3; done
node --import tsx tests/sim.economy.ts --complete
for i in 0 1 2; do node --import tsx tests/sim.economy.ts --roll "$i" 3 matrix; done
node --import tsx tests/sim.economy.ts --report matrix
```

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

## Bigger waves

Every rank sends more troops, and packs start at five instead of four, so more of them are on the field at once. Troop health and damage are unchanged. Rewards are divided by the same factor, so a won battle pays the same. Both builds played one script with level-scaled heroes and no gear on Emberfall Keep, ignoring cores, with 16 seeds per rank and 24 on Apocalypse. Heartstone health and peak counts are means over all runs.

| Difficulty | Hero level | More troops | Wins before | Wins now | Heartstone before | Heartstone now | Peak before | Peak now | XP before | XP now |
| ---------- | ---------: | ----------: | ----------: | -------: | ----------------: | -------------: | ----------: | -------: | --------: | -----: |
| Normal     |          1 |         20% |       16/16 |    16/16 |              100% |           100% |          32 |       38 |       569 |    569 |
| Hard       |         20 |         18% |       16/16 |    16/16 |              100% |           100% |          39 |       47 |       753 |    751 |
| Nightmare  |         40 |         18% |       16/16 |    16/16 |              100% |           100% |          49 |       60 |       978 |    976 |
| Inferno    |         55 |         17% |       16/16 |    16/16 |               99% |            99% |          59 |       67 |     1,227 |  1,224 |
| Chaos      |         70 |         15% |       16/16 |    16/16 |               96% |            90% |          67 |       81 |     1,700 |  1,694 |
| Chaos      |         30 |         15% |       16/16 |     9/16 |               77% |            39% |          69 |       76 |     1,700 |  1,128 |
| Apocalypse |         85 |          8% |       15/24 |    11/24 |               27% |            20% |          78 |       79 |     1,615 |  1,116 |

XP only drops where battles are lost. The Apocalypse baseline in this table already uses the smaller pack bonus. Its first trial kept the larger packs and won 4 of 16, so Apocalypse and Rifts add one troop less per pack than before.

Fresh heroes with starting gear won 16 of 18 Guard runs on Normal, down from 18. The regional script won 59 of 60 Campaign runs, down from 60. Over 28 seeds it won the eighth hunt 3 times instead of 6 and the last hunt 6 times in both builds. With cores, holding for Nova on the larger waves broke 4, 3 and 1 of the defenses on Nightmare, Inferno and Chaos, and reached Nova 2, 4 and 7 times.

A solo server tick stays far below its 33 ms budget. An eight-seat raid peaked at 94 enemies on Normal instead of 79. Its 99th percentile tick took 1.9 to 2.0 ms against 1.7 to 1.9 ms, and each player received 65 KiB per second instead of 58. On Apocalypse the raid already reached the limit of 220 regular troops, which has not moved. No phone or real GPU was measured.

## Harder Normal to Inferno

The scripted Engineer still won every battle from Normal to Inferno after the bigger waves, often without a scratch on the Heartstone. Troops on these four ranks now have more health and hit harder, and from Hard up they arrive in packs of one more. Troop counts, bosses, rewards, Chaos and higher are unchanged.

| Difficulty | Troop health  | Troop damage  | Extra per pack |
| ---------- | ------------- | ------------- | -------------- |
| Normal     | 0.43 to 0.50× | 0.42 to 0.48× | 0              |
| Hard       | 0.56 to 0.74× | 0.51 to 0.62× | 1 to 2         |
| Nightmare  | 0.71 to 0.94× | 0.61 to 0.73× | 2 to 3         |
| Inferno    | 0.90 to 1.07× | 0.72 to 0.80× | 3 to 4         |

Both builds played the same scripts on 31 December 2026, without gear. The Engineer row uses 16 seeds on Emberfall Keep. The class row plays all six classes on four seeds each.

| Difficulty | Hero level | Engineer wins | Heartstone left | All classes    | XP per battle  |
| ---------- | ---------: | ------------- | --------------- | -------------- | -------------- |
| Normal     |          1 | 16 to 16      | 100% to 100%    | 16 to 17 of 18 | 569 to 569     |
| Hard       |         20 | 16 to 16      | 100% to 100%    | 18 to 16 of 24 | 751 to 754     |
| Nightmare  |          5 | 16 to 16      | 99% to 98%      | –              | 976 to 976     |
| Nightmare  |         40 | 16 to 16      | 100% to 99%     | 12 to 11 of 24 | 976 to 976     |
| Inferno    |         12 | 16 to 15      | 96% to 89%      | –              | 1,224 to 1,148 |
| Inferno    |         25 | 16 to 14      | 98% to 85%      | –              | 1,224 to 1,077 |
| Inferno    |         55 | 16 to 14      | 99% to 86%      | 12 to 9 of 24  | 1,224 to 1,088 |

XP only drops where battles are lost. The Normal class cell is the Guard plan with fresh heroes from `sim.balance.ts`. Reaper and Alchemist without gear already lost most scripted battles from Hard up, and the script does not dodge or use melee well, so a person should do better than these rows. The Engineer with Mortars and Bolt turrets still holds Hard and Nightmare in every run. Going further would bring those ranks close to Chaos and cost the weaker classes more wins.

A careful solo Expedition at level 30 won 12, 11, 8 and 6 of 12 from Normal to Inferno, against 12, 11, 9 and 6. Hunts at each region's level won 85 of 120 against 84. Campaign won 59 of 60 in both builds. Rift hunters are built from troop health, so their bonus was lowered to keep the risk of charging a core about the same.

## Horde waves

Every third wave ends with over 300 weaker enemies on the field at once. A horde that would meet a boss comes one wave earlier. The [balance script](../tests/hordes.balance.ts) played both builds on 31 December 2026 with level-scaled heroes, no gear and no cores. XP, items and Heartstone health are means, so lost battles lower them.

| Battle                   | Difficulty | Hero level | Wins           | Most alive | Final Heartstone | XP             | Items    |
| ------------------------ | ---------- | ---------: | -------------- | ---------- | ---------------- | -------------- | -------- |
| Emberfall, Engineer      | Normal     |          1 | 16 to 16 of 16 | 38 to 311  | 100% to 100%     | 569 to 640     | 20 to 20 |
| Emberfall, Engineer      | Hard       |         20 | 16 to 16 of 16 | 48 to 310  | 100% to 100%     | 755 to 861     | 24 to 24 |
| Emberfall, Engineer      | Nightmare  |         40 | 16 to 16 of 16 | 59 to 309  | 99% to 99%       | 973 to 1,118   | 28 to 28 |
| Emberfall, Engineer      | Inferno    |         55 | 16 to 16 of 16 | 67 to 317  | 94% to 94%       | 1,224 to 1,414 | 34 to 34 |
| Emberfall, Engineer      | Chaos      |         70 | 15 to 15 of 16 | 83 to 320  | 88% to 89%       | 1,540 to 1,796 | 35 to 35 |
| Emberfall, Engineer      | Apocalypse |         85 | 13 to 13 of 32 | 93 to 320  | 42% to 45%       | 936 to 1,088   | 15 to 15 |
| Emberfall, other classes | Normal     |          1 | 47 to 46 of 60 | 53 to 385  | –                | –              | –        |
| Emberfall, other classes | Nightmare  |         40 | 20 to 22 of 60 | 65 to 391  | –                | –              | –        |
| Fifth region, Engineer   | Normal     |         60 | 8 to 8 of 8    | 51 to 372  | 88% to 88%       | 657 to 780     | 28 to 28 |
| Fifth region, Engineer   | Inferno    |         60 | 8 to 8 of 8    | 84 to 377  | 41% to 41%       | 1,405 to 1,739 | 46 to 46 |
| Expedition, Engineer     | Normal     |         30 | 24 to 21 of 24 | 66 to 394  | 95% to 98%       | 860 to 1,052   | 56 to 51 |
| Expedition, Engineer     | Nightmare  |         30 | 15 to 17 of 24 | 98 to 400  | 90% to 96%       | 1,305 to 1,827 | 70 to 73 |
| Survival to wave 7       | Normal     |         20 | 16 to 16 of 16 | 67 to 376  | –                | 364 to 449     | 25 to 26 |
| Survival to wave 7       | Nightmare  |         60 | 2 to 4 of 16   | 168 to 374 | –                | 80 to 201      | 4 to 9   |

On Normal the Reaper won 5 of 12 battles instead of 8, while the Vanguard and the Alchemist won more. The Normal Expedition lost three more of 24. Such differences are close to the noise of these samples, and the script does not dodge.

Every kill in a horde wave pays twice its XP share, bosses excepted. A won five-wave Campaign pays 12% more XP on Normal, 14 to 16% more up to Inferno and 17% more on Chaos. Gold and items stay the same, and battles last about as long as before. The [estimated hours](#skill-point-pacing) to level 100 fall by 11 to 14%.

An eight-seat Raid peaked at 400 enemies. Before the vanguard was added, its 99th percentile server tick took 2.2 ms on Normal and 3.2 ms on Apocalypse, no more than without hordes. No phone or real GPU was measured. Eight-seat Raids were not checked for win rates beyond one scripted victory.

## Skill point pacing

Before this change a hero earned 105 points by level 100 and then stopped. A full tree cost 1,068, so nobody could complete it, and a keystone worth about four ordinary skills cost only two points. Keystones now cost four and a full tree costs 1,248. Points come from these sources.

| Source          | Points                                                                   |
| --------------- | ------------------------------------------------------------------------ |
| Hero level      | 6 at level 1, then 1 per level                                           |
| Milestones      | 2 at every tenth level, for 125 in total at level 100                    |
| Prestige        | 10 per rank for that hero                                                |
| Account mastery | 2 per rank (2,500 XP) for heroes that have reached level 100 or prestige |

The hours below are estimates. On 31 December 2026, with [horde waves](#horde-waves), the [pacing driver](../tests/skills.pacing.ts) measured XP and combat time in three solo Engineer wins per rank on Emberfall Keep (seeds 256, 42 and 1789 at levels 85, 50 and 55) on Linux x64 and Node 24.24.0. It adds an assumed 60 seconds between runs and extrapolates the rate to a single hero without prestige. Two of three Apocalypse runs were lost, so that rank has no estimate. Hero paths are the 21 paths that always affect the hero, without weapon, ability and defense paths.

| Difficulty | XP per hour | Level 100 | Hero paths | Full tree |
| ---------- | ----------: | --------: | ---------: | --------: |
| Normal     |       3,175 |    33.7 h |     86.0 h |   475.8 h |
| Hard       |       4,227 |    25.3 h |     64.6 h |   357.3 h |
| Nightmare  |       5,514 |    19.4 h |     49.5 h |   274.0 h |
| Inferno    |       6,888 |    15.5 h |     39.7 h |   219.3 h |
| Chaos      |       9,257 |    11.6 h |     29.5 h |   163.2 h |

The skill point change left the time to level 100 alone. Without horde waves it was 37.9, 28.9, 22.1, 17.8 and 13.5 hours. Extra points past level 100 mostly help in high Rifts. A one-off check gave a level 100 Engineer with starter gear 125 points, all hero paths or a full tree on the same three seeds. All three builds won every run from Chaos through Rift 10. At Rift 15 and Rift 20 the 125-point build won two of three, while the larger builds won all of them with the Heartstone undamaged. Other classes, party play and geared heroes were not measured. Reproduce the pacing table with `node --import tsx tests/skills.pacing.ts`.

## Prestige attributes

Every prestige adds one permanent [attribute](../packages/progression/attributes.ts) to the 10 skill points. Each can be taken three times, so bonuses stop growing after 24 choices however often a hero prestiges. These are scripted solo Chaos Campaigns on Emberfall Keep with a level 25 Engineer, without gear, cores or skills, over 16 seeds (100 to 115).

| Attributes             |  Wins | Average last wave |
| ---------------------- | ----: | ----------------: |
| None                   | 11/16 |               3.9 |
| Fortification, 3 times | 13/16 |               4.4 |
| Strength, 3 times      | 15/16 |               4.8 |
| Each of the eight once | 15/16 |               4.8 |
| All 24                 | 16/16 |               5.0 |

Two or three wins are within the noise of 16 battles. At level 50 the script won seven of eight with or without one Strength. Wisdom's effect is an estimate: three choices give 45% more hero XP, so the next level 100 takes about 31% less time, from 33.7 to 23.2 hours on Normal. Other classes, parties, geared heroes and high Rifts were not measured. Reproduce with `node --import tsx tests/prestige.balance.ts 4:25 16 "" 555 000 01234567 000111222333444555666777`.

## Defense cores

A core changes behavior and never adds direct damage. The [rules](../packages/content/cores.ts) and [powers](../packages/content/twists.ts) hold every number. These are scripted Apocalypse battles over 16 seeds with a level 85 builder and no gear. Six of the twelve or so placed defenses carry the core.

| Defense     | Without a core | Power            | Nova core | Perfect Nova core |
| ----------- | -------------: | ---------------- | --------: | ----------------: |
| Mortar      |        9 of 16 | Scorched earth   |   9 of 16 |          11 of 16 |
| Mortar      |        9 of 16 | Twin load        |   8 of 16 |          10 of 16 |
| Bolt turret |        7 of 16 | Spotter          |   7 of 16 |           7 of 16 |
| Bolt turret |        7 of 16 | Suppressing fire |   5 of 16 |          10 of 16 |

Differences of two or three wins are within the noise of 16 battles. An earlier perfect Scorched earth won 14 of 16, so its burn was cut from 10% to 7% of the hit each second and its radius from 3.2 to 3 metres. Most other defenses do not carry this script through Apocalypse with or without a core, so their powers are checked for behavior but not for win rate.

### Named cores

A named core follows the same rule: a new behavior, a drawback and little change in damage. Two checks ran on 31 December 2026. The first repeats the scripted Apocalypse battles above on the current waves, with 16 seeds and a perfect core, for the two defenses that can carry them.

| Defense     | Without a core | Best ordinary power | Named core       |
| ----------- | -------------: | ------------------- | ---------------- |
| Bolt turret |        5 of 16 | Either one, 5 of 16 | Breaker Wheel, 6 |
| Ballista    |        1 of 16 | Long shot, 4 of 16  | The Last Star, 3 |

The second stands three copies of a defense and two Bolt turrets on one lane, sends the same 120 Apocalypse troops with ten times their health at them and counts the total damage. The average of four seeds shows how a power changes the output of a group that never runs out of targets.

| Defense         |   Plain | Ordinary powers    | Named core |
| --------------- | ------: | ------------------ | ---------: |
| Frost aura      | 135,196 | 114,752 to 138,966 |    139,121 |
| Gravity well    | 167,170 | 153,487 to 165,215 |    167,186 |
| Bolt turret     |  24,265 | 22,511 to 22,980   |     24,440 |
| Drone nest      |  27,727 | 24,269 to 27,928   |     28,795 |
| Ballista        |  25,421 | 23,125 to 25,065   |     30,801 |
| Soul lantern    |  44,003 | 36,271 to 41,428   |     48,155 |
| Spectral blades | 106,148 | 46,360 to 128,284  |     85,247 |
| Volatile mine   |  97,487 | 103,062 to 113,530 |    117,962 |

The Last Star first reached 39,916 and the Heart of the Colossus 134,948, so both had their second hit cut. Maw's Teeth and Regent's Garden need kills to work, which this test rarely gives. Against troops with three times their health, a trench with Regent's Garden let none through, where the plain one let 9 of 120 pass. Marshal's Oath was checked for behavior only. No battle with a person at the controls was measured. The drop chances are estimates for a hunt of many Apocalypse evenings. Reproduce with `node --import tsx tests/twists.balance.ts 8,12 16 6` and `node --import tsx tests/twists.field.ts '*' 4 5 10`.

### Charging a core

Holding out for Nova is meant to be a gamble. Each cell counts one script over 16 seeds on Emberfall Keep, with Mortars and Bolt turrets and no gear. It never guards the core or picks a safer spot for it. "Broken" counts cores lost in battles that were still won. Apocalypse lists every broken core, since its losses come with a lost battle. All rows were measured again after the [harder troops](#harder-normal-to-inferno).

| Difficulty | Hero level | Wins, core ignored | Wins, holding for Nova | Blaze | Nova | Broken holding for Nova | Broken sealing at Flame |
| ---------- | ---------: | -----------------: | ---------------------: | ----: | ---: | ----------------------: | ----------------------: |
| Normal     |          1 |                 16 |                     16 |     – |    – |                       0 |                       0 |
| Hard       |         20 |                 16 |                     16 |     9 |    – |                       0 |                       0 |
| Nightmare  |         40 |                 16 |                     16 |     4 |    3 |                       4 |                       0 |
| Inferno    |         55 |                 14 |                     14 |     3 |    5 |                       2 |                       0 |
| Chaos      |         70 |                 16 |                     16 |     5 |    7 |                       1 |                       0 |
| Apocalypse |         85 |                  7 |                      5 |     1 |    8 |                      11 |                      10 |

In the first version no core broke below Apocalypse, and Nightmare and Inferno never reached Nova. Rift hunters now open closer, come three times per wave, are tougher and feed the core when they fall. Reproduce with `node --import tsx tests/twists.balance.ts 10 16 6` and `node --import tsx tests/cores.balance.ts <difficulty> 16 0 <level> 0,3,5`.

## Boss powers

Scripted solo Campaigns on Emberfall Keep with an Engineer, without gear stats, cores or skills, over the same 16 seeds (100 to 115). Each row adds one power and nothing else. Weapon powers compare with the same weapon without one, at a difficulty where that weapon wins about half its battles. The script jumps twice, dodges and blocks on a fixed rhythm on both sides, aims at weak points and casts whenever it can.

| Power          | Difficulty, hero level | Wins without | Wins with | Last wave without | Last wave with |
| -------------- | ---------------------- | -----------: | --------: | ----------------: | -------------: |
| Oathfire       | Inferno, 50            |            6 |        10 |               2.8 |            3.7 |
| Fissure        | Inferno, 50            |            7 |        12 |               3.1 |            4.2 |
| Severed chains | Inferno, 25            |            9 |        14 |               3.6 |            4.6 |
| Refraction     | Inferno, 25            |           10 |        16 |               3.6 |            5.0 |
| Thornburst     | Chaos, 25              |            8 |         9 |               3.4 |            3.6 |
| Floodgate      | Chaos, 25              |            8 |         8 |               3.4 |            3.4 |
| Whiteout       | Chaos, 25              |            8 |         7 |               3.4 |            3.6 |
| Skydive        | Chaos, 25              |            8 |         9 |               3.4 |            3.6 |
| Alignment      | Chaos, 25              |            8 |        11 |               3.4 |            4.1 |
| Collapse       | Chaos, 25              |            8 |        11 |               3.4 |            3.8 |

On Apocalypse at level 85 the same Engineer wins 2 of 16 without a power, 5 with Skydive, 4 with Alignment, 5 with Collapse and 5 with Thornburst, Whiteout, Skydive, Alignment and Collapse together. An earlier version reached 10 with those five, so the sun and the rift were cut. Differences of one or two wins are within chance. The script triggers Thornburst and Whiteout less than once a minute and never lures enemies, so a person should get more from them.

With 400 enemies around one hero and two defenses, a power added at most 0.02 ms to the mean time for input, defenses and shots, and its 99th percentile stayed under 0.6 ms of a 33 ms step. Enemy thinking is not part of that time. Measured on a shared cloud machine.

Reproduce with `node --import tsx tests/powers.balance.ts 4:25 16 none brave`, `node --import tsx tests/powers.balance.ts 4:25 16 7+9 brave` and `node --import tsx tests/powers.bench.ts`.

## Mastery moves

Extra damage over one simulated minute, against holding the trigger alone. The targets do not move, every move is used the moment it is ready and the hero returns to the starting point after it. Real fights will differ: this leaves out what the moves do to enemies and to the hero's position, which is most of their value. Moves that take the weapon out of your hands can cost damage against one target.

| Weapon           | One target, learned | One target, evolved | Five targets, learned | Five targets, evolved |
| ---------------- | ------------------- | ------------------- | --------------------- | --------------------- |
| Assault rifle    | 3%                  | 3%                  | 3%                    | 3%                    |
| Shotgun          | 3%                  | 3%                  | 22%                   | 20%                   |
| Sniper rifle     | 22%                 | 22%                 | 22%                   | 22%                   |
| Minigun          | -14%                | -14%                | 39%                   | 39%                   |
| Rocket launcher  | 16%                 | 16%                 | 15%                   | 15%                   |
| Bow              | 2%                  | 2%                  | 17%                   | 23%                   |
| Crossbow         | 5%                  | 13%                 | 5%                    | 45%                   |
| Staff            | 26%                 | 25%                 | 44%                   | 33%                   |
| Wand             | 14%                 | 14%                 | 45%                   | 60%                   |
| Greatsword       | 9%                  | 18%                 | 9%                    | 15%                   |
| Dual daggers     | -3%                 | 10%                 | 0%                    | 15%                   |
| Scythe           | 6%                  | 6%                  | 6%                    | 6%                    |
| Hammer           | 21%                 | 32%                 | 7%                    | 19%                   |
| Sword and shield | 7%                  | 7%                  | 4%                    | 6%                    |
| Grenade launcher | 10%                 | 10%                 | 12%                   | 12%                   |

Reproduce with `node --import tsx tests/techniques.balance.ts`.

The table leaves out the other steps. Momentum needs kills, Quick holster needs a second weapon, and the second use of a mastered move only adds one more at the start.

Practice pays 100 per mission, divided over its waves, plus 10% per rank above Normal. Three simulated solo wins on Normal earned 79, 79 and 86 because the hero also built defenses. That makes about 5 missions to learn a move and an estimated 115 to 130 to master it. Proficiency would have been a poor measure: it follows damage and earned 798 to 1,411 in the same three runs, and up to 5,464 in others.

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

### Boon drafts

On 30 December 2026 the `deep` policy was repeated with the first eight [boons](Players.md#boons) and again with `--no-boons`. Both sides used rotating bosses, the same three seeds and all six starting classes, taking the first boon offered. Each side extracted from 9 of 18 runs, with the same three classes succeeding. A run to wave 12 has only two drafts, so this shows that early waves did not become easier. It does not rank the boons.

Four longer pairs used level-100 Vanguards and Engineers with starter equipment on seeds 42 and 256, for up to 60 simulated minutes.

| Hero     | Seed | Without boons        | With boons           |
| -------- | ---: | -------------------- | -------------------- |
| Vanguard |   42 | Lost on wave 26      | Still going, wave 36 |
| Vanguard |  256 | Lost on wave 30      | Lost on wave 35      |
| Engineer |   42 | Still going, wave 38 | Still going, wave 39 |
| Engineer |  256 | Still going, wave 35 | Lost on wave 35      |

The sample is too small to tune individual boons. Party play and human choices were not measured.

### Expedition routes

On 31 December 2026 a [scripted Engineer](../tests/expedition.balance.ts) played full Expeditions on the same seeds before and after the route map. The careful plan mends, stocks up and takes the safe gate. The bold plan looks for boons first and takes the dangerous gate. Before the map, those plans differed only in the gate.

| Difficulty | Hero level | Party | Plan    | Wins before | Wins after |
| ---------- | ---------: | ----: | ------- | ----------: | ---------: |
| Normal     |         30 |     1 | Careful |       12/12 |      12/12 |
| Hard       |         30 |     1 | Careful |       10/12 |      11/12 |
| Nightmare  |         30 |     1 | Careful |        8/12 |       9/12 |
| Inferno    |         30 |     1 | Careful |        3/12 |       6/12 |
| Chaos      |         60 |     1 | Careful |        1/12 |       4/12 |
| Apocalypse |         60 |     1 | Careful |        0/12 |       0/12 |
| Hard       |          1 |     1 | Careful |         6/8 |        7/8 |
| Nightmare  |         12 |     1 | Careful |         4/8 |        6/8 |
| Inferno    |         12 |     1 | Careful |         1/8 |        4/8 |
| Inferno    |         30 |     3 | Careful |         5/6 |        5/6 |
| Normal     |         30 |     1 | Bold    |        8/12 |      10/12 |
| Hard       |         30 |     1 | Bold    |        6/12 |       6/12 |
| Nightmare  |         30 |     1 | Bold    |        3/12 |       3/12 |
| Inferno    |         30 |     1 | Bold    |        1/12 |       1/12 |

Careful runs held about three boons and bold runs four to six. A won run still takes about 20 simulated minutes. Inferno and Chaos became somewhat easier for a careful player. The samples are small, one class was tested and people were not measured.

### Companion forms

On 31 December 2026 a [scripted defender](../tests/companions.balance.ts) played each mature companion plain and in both [forms](Players.md#companion-forms) on the same eight Chaos seeds. Numbers are wins out of eight. The build predates the harder Normal to Inferno waves, which leave Chaos alone. Elderwood, Mesmer, Riftknot and Singularity were remeasured after their numbers were raised.

| Companion        | Plain | Stays beside you | Goes where you aim |
| ---------------- | ----: | ---------------: | -----------------: |
| Baby Dragon      |     5 |    Hearthdrake 7 |     Cloudscourge 7 |
| Mechanical Owl   |     6 |        Deadeye 8 |       Watchtower 7 |
| Spirit Fox       |     6 |      Dreamtail 8 |        Trickster 7 |
| Stone Golem      |     5 |       Guardian 5 |          Rampart 7 |
| Phoenix          |     5 |      Everflame 5 |          Sunpyre 8 |
| Slime            |     5 |   Mirror Jelly 5 |         Bog King 6 |
| Thunder Wolf     |     7 |      Stormfang 8 |       Packrunner 7 |
| Mimic            |     6 |        Glutton 6 |    Treasure Trap 7 |
| Moss Stag        |     6 |      Wildheart 6 |        Elderwood 4 |
| Clockwork Beetle |     7 |        Foreman 7 |      Fieldwright 7 |
| Glass Moth       |     6 |      Prismwing 8 |           Mesmer 5 |
| Tide Otter       |     7 |    Bubbleguard 7 |       Tidecaller 8 |
| Ember Lynx       |     5 |      Shadowpaw 5 |          Trapper 7 |
| Frost Finch      |     5 |   Frostfeather 7 |         Blizzard 7 |
| Rift Ray         |     6 |       Riftknot 5 |      Singularity 5 |
| **Total of 120** |    87 |               97 |                 99 |

The script never dodges and rarely comes close to dying, so Shadowpaw, Wildheart, Everflame, Mirror Jelly and Bubbleguard played exactly like the plain companion. It also aims every command at troops, which wastes a grove meant for heroes and defenses. A difference of one or two wins is within chance at this sample size. Party play and human choices were not measured.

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
