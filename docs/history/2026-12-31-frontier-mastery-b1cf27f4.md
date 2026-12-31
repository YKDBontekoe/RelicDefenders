# Weapon mastery during Open World travel

Mounting paused a charged Wallbreaker until dismount, while fast travel left a staff swap pointing at the old location. [Travel](../../packages/sim/frontier/roads.ts) now [lowers weapons](../../packages/sim/techniques.ts) after validation, dropping unfinished moves and retaining cooldowns. [Siege recovery](../../packages/sim/frontier/checkpoint.ts) does the same on first admission because a stored draw without its live technique could fire a normal round. Saving a live battle leaves its moves intact.

The [three simulation regressions](../../tests/sim.frontier-mastery.test.ts) reproduced these cases before the fix and passed afterward. They also cover rejected travel, the next deliberate shot and continued play in the original battle.
