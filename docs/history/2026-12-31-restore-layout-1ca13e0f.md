# Preview the lost castle at the reclaimed core

After defeat, [construction](../../packages/sim/frontier/construction.ts) credited the new core correctly but the greeting still sent players to place a first wall. The two automatic slots displayed the same protected layout. [The core prompt](../../apps/client/play/fieldKit.ts) now offers a preview of the pre-siege design on an empty site before another fight. [Blueprints](../../apps/client/ui/castle/blueprints.tsx) shows that copy once and still lists every named save.

[Rebuilding](../../apps/client/play/fieldPlans.ts) uses the current hero prices, one check per support and the current position. It renders [the proposed pieces](../../apps/client/render/world/estates.ts) around the real core. Canceling, walking away and blocked previews spend nothing. Confirming only sends a plan reference and maximum price. The server still validates the full layout, prices each item and assigns the builders. A higher total is rejected, and older clients can still omit the price cap.

[Recovery tests](../../tests/client.frontier-rebuild.test.ts) exercise a loss and a reloaded estate, a level mismatch, standing inside a future wall, insufficient funds, a stale quote, both queued jobs and the next automatic save. The [browser replay](../../tests/browser.siege.ts) uses a fresh guest and a two-wall design.

The [drawing test](../../tests/art-castle-ruins.test.ts) checks that the preview shows the two proposed walls around the existing core. Cancel removes both outlines. The simulation also rejected an order one gold above its limit without spending funds or reserving builders.

A separate recovery used two walls and a Bolt turret. Removing its builder blocked the whole 79-gold design and showed which defense was unavailable. Restoring that hero outside the deck restored the quote and allowed the purchase. Clearing an empty courtyard after a win keeps **Prepare siege** first.
