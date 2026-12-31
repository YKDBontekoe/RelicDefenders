# Show when the castle fell

An unguarded castle fell to the first wave. The stored count of completed waves was correctly zero, but [History](../../apps/client/ui/castle/management.tsx) used it as the number of the attacking wave. [Show the next wave on a defeat](../../apps/client/play/siegeChart.ts) and keep the original count for cash-outs, personal bests and payouts. No migration is needed.

[The unguarded simulation](../../tests/client.frontier-scouting.test.ts) reproduced a zero label and now shows one. It also checks defeat versus cash-out after five clears. The [browser scenario](../../tests/browser.siege.ts) checks zero weapon markers for an undefended castle, exactly two for a defended one and the wallet and loss ledger after reclaiming.
