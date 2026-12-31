# Find the castle recovery checks

The [Open World guide](../Frontier.md#recovery-checks) now points from each recovery rule to its regression test. A simulation test can check the price of a rebuild or the order of arriving squads, while the [database suite](../../tests/frontier.postgres.test.ts) exercises real transaction rollback, replay and plot reservations. The browser playthroughs below the list cover placing the order through the game.

Check the guide with `npm run check:docs` and use the local database command in the guide to run the transaction paths.
