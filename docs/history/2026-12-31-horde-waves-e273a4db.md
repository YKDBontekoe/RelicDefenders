# Horde waves

The owner wants hundreds of enemies on a map at once. The spawn schedule kept battles to 40 to 130 live enemies, far below the old limit of 240. Every third wave now ends in a horde with over 300 alive at once. The owner chose this over bigger crowds in every wave and over a separate Horde mode, because it leaves most of the tuned balance alone.

- A [horde](../../packages/content/assault.ts) sends at least 540 troops. The first 22% march as usual and the rest break in during the last 24 seconds. An earlier version sent everyone at once. Those waves were over in 35 seconds and a Raid fell below its half hour.
- Each troop has less health and damage, so that scripted win rates stay close to the old ones.
- A horde comes one wave early when a boss is due, because a boss should not drown in a crowd. Boss hunts and Indoor sieges have none. They are short and use authored formations.
- Every kill in a horde pays twice the XP share, because the owner wants more kills to mean more XP. Gold, equipment, essence and elite core drops add up to those of an ordinary wave.
- The live limit rises to 420 for these waves only.

[Density tests](../../tests/sim.density.test.ts) check the schedule, the crowd and the rewards. [Balance](../Balance.md#horde-waves) has the measurements. No phone or real GPU was measured.
