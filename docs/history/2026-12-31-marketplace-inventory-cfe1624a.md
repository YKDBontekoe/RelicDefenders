# Reveal purchased gear in Inventory

The [collection playthrough](../../tests/browser.collection.ts) saved the Vault view, bought a rifle and timed out before it could drag the item. The purchase selected the right item but the saved filter hid it. [Quartermaster](../../apps/client/ui/community/stock.tsx) now keeps the last purchase for the active shop panel and uses the existing [direct item link](../../apps/client/navigation.ts) for that product. Opening a different listing, visiting again or opening Inventory normally uses the usual filters.

The [marketplace regression](../../tests/progress.community.test.ts) saves both a search and the Vault view, buys a weapon, checks the selected tile against the purchase and opens Inventory again to check both preferences. The [full playthrough](../../tests/browser.collection.ts) checks the selected rifle, the highlighted second slot, the equip response and the Vault filter after returning to the Quartermaster.

The isolated browser test reproduced the Vault selection with the original shortcut. With the new link, it opened all storage, selected the purchased weapon and restored the previous view on the next visit.
