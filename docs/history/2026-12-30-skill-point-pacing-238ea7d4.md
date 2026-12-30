# Skill point pacing

Points used to stop at level 100 with a tenth of the tree filled, and Prestige took them away for a cosmetic. A full tree is now a long-term goal. [Point sources](../../packages/progression/skills.ts) are derived from level, prestige and mastery, which are already saved, so no save format or migration changes. Existing mastery and prestige count at once.

Keystones cost four points instead of two because each is worth about four ordinary skills. Milestone points at every tenth level offset most of that. A build that now costs more than its hero has earned stays active and can shrink or be rearranged, but not grow. Saved loadouts get no such allowance, because they could otherwise carry spent points past a prestige. An expensive old preset may therefore need a few more points before it applies.

Mastery points wait for level 100 so that a new recruit cannot start with a veteran's tree. Prestige keeps them. The trade-off is that a prestiged hero is strong at low level.

[Path tests](../../tests/skillPaths.test.ts) learn a full tree for every class and cover old builds, presets and point sources. The [community panels](../../tests/progress.community.test.ts) exercise the screen against PostgreSQL. See the [pacing estimates](../Balance.md#skill-point-pacing).
