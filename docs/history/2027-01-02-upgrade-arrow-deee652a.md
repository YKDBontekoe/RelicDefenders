# Make the green arrow follow the comparison

The owner asked for the arrow on items to agree with the gear comparison. It used to mark any item with a better rarity or level for any deck hero, so it also sat on trade-offs. [One rule](../../apps/client/ui/builds/verdict.ts) now decides the arrow in Inventory, item details, the floor pickup and the mission report: nothing may get worse for the hero in question.

`possibleUpgrade` is unchanged and still protects gear from automatic salvage and **Select spare**. Tightening that rule would recycle trade-offs a player may want.

A comparison now passes only the worn gear and the new item to `buildHero`, which reads nothing else. On a local profile with 499 items, comparing the whole bag in Node fell from about 140 ms to 35 ms, with identical results for 158 comparisons. Inventory keeps the outcome until gear or hero changes.
