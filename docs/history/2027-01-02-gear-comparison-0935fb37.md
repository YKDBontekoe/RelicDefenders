# Compare bag gear with worn gear on hover

The owner asked for a clear hover view of what found loot would improve. Pointing at a tile in the bag opens [a card](../../apps/client/ui/builds/compare.tsx) with the worn item, the new item and both totals for each bonus that changes. The card sits beside the list so the other tiles stay visible. Tiles with a card have no `title`, so a tooltip never appears on top of it.

The numbers come from the same `compareGear` as the pickup card and the mission report. They cover the whole build, including gained and broken set bonuses. Only an item without a single loss is called an upgrade, because the game cannot weigh speed against health for a player. The green arrow on a tile still follows rarity and level for the whole deck, so it can sit on an item that is a trade-off for this hero.

Selecting an item now aims at an empty position first and then at the lowest-level item, the same choice as the card. Touch has no hover, so the selected item lists the same changes right under its name. This replaces the older split between hero and defense bonuses.
