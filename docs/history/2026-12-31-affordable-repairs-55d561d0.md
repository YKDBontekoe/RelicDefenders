# Spend the repair budget on the defenses first

With just enough gold to repair a damaged core and turret, the earlier order spent it on the core, a chair and a wall. The [repair order](../../packages/content/frontier/economy.ts) sorts the core, defenses, fortifications and structural pieces, facilities and production, then furnishings. Lower health takes priority within a group. The [drawer](../../apps/client/ui/castle/repairs.tsx) shares this order with [construction](../../packages/sim/frontier/construction.ts). Owners can still make a custom selection.

The [budget regression](../../tests/sim.frontier-construction.test.ts) checks which builders start, which pieces survive untouched and whether a quote can be exceeded after a wallet change. The optional upper bound keeps earlier requests readable. The server still calculates the actual total.
