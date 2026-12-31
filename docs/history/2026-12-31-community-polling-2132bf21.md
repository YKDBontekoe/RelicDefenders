# End the second browser session after the trade

The [two-browser check](../../tests/progress.community.test.ts) kept the buyer's tab polling while the seller visited inventory, the forge, pets and the journal. Both players' trade results are checked before closing the buyer's tab. The [fixture](../../tests/community.fixture.ts) keeps the short exchange interval for the party conversation and uses the game's [normal polling logic](../../apps/client/polling.ts) on the other screens.

The isolated test reached the Challenges panel before exceeding its two-minute deadline. The isolated rerun passed through the final Daily challenge with the original timeouts, viewports, screenshot sizes and transaction assertions. It finished close to the test deadline. Concurrent captures may still be sensitive to load. Only the test fixture and its browser sessions changed.
