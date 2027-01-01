# Wait for the release between campaign pickups

The [campaign journey](../../tests/browser.journey.ts) now observes a fresh party snapshot with released buttons between loot pickups. The old pause could end before the next input frame on SwiftShader. The [simulation](../../packages/sim/input.ts) correctly kept Interact held, so another press did nothing and the report check could stall after the last wave.

The test still requires every pickup to reduce the browser’s private loot count. The interval between pickups now depends on snapshot delivery. The input protocol and game timing stay unchanged.
