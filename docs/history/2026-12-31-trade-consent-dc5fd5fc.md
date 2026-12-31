# Confirm the exact auction weapon in an edited trade

The [collection playthrough](../../tests/browser.collection.ts) reached the buyer's counteroffer and timed out waiting for a save. The old step chose the first equipment option and armed the save wait before locating the button. It now chooses the rifle by its purchase ID, checks that the choice persists, and verifies that Update offer is enabled. SwiftShader runs focus the same button and press Enter. Hardware runs retain the mouse click. Neither path changes the timeout or bypasses confirmation.

The [two-browser community test](../../tests/progress.community.test.ts) also trades the auction winner's Shotgun after the other player confirms a gold offer. Both views must show the new item with both confirmations cleared before a second agreement transfers the weapon and gold. Run `npm run test:integration -- --database` for the panels and `npm run test:collection` for the full visit.
