# Expedition routes

An Expedition used to offer one decision per region, a safe or a dangerous road. Each region is now a small [map of stops](../../packages/sim/route.ts) with supplies, warbands, Vesper's wagon, shrines and encounters before the boss gate. Every stop still ends in a wave, so runs keep their nine waves and rough length, and a rest stop cannot be farmed.

Mana is the only currency on the road. It already competes with building, disappears with the run and needs no save format or migration. Offers print their exact price, odds and burden, and the last one is always free. Votes are shared but purchases are [private](../../packages/sim/stops.ts), so a party never argues over a purse. A 20-second limit after the first vote keeps one idle player from holding up the rest.

Six new boons appear only here, which leaves Endless Rift drafts unchanged. The trade-off is a protocol change, so client and server must be deployed together. Scripted careful runs won more often on Inferno and Chaos. See the [measurements](../Balance.md#expedition-routes).

[Rule tests](../../tests/sim.journey.test.ts) cover the map, votes, wares, wagers and burdens. A [two-client check](../../tests/network.journey.ts) votes, answers and reconnects on a real server. The [HUD check](../../tests/hud/journey.ts) covers desktop and phone layouts. A physical phone, GPU and controller were not tested.
