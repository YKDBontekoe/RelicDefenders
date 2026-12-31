# Another place to build

One early claim can cover the Greenvale sign and most of a new arrival's view. The [crossroads post](../../packages/content/frontier/trails.ts) then moves into the protected entry path. Asking for open land uses a [read-only survey](../../packages/content/frontier/survey.ts) around the actual player. A private trail is a hint, so an earlier buyer still wins and a newly occupied destination dismisses the flag.

The [database race](../../tests/frontier.postgres.test.ts) checks that the second guest keeps their gold, finds a clear site, cannot buy it remotely and can settle there in person. [Sign and route checks](../../tests/client.frontier-survey.test.ts) cover other guests, crowding and interrupted directions.

A [second browser guest](../../tests/browser.frontier.ts) also exposed a search failure after walking a few steps. Player positions can be fractional. The [range query](../../packages/db/frontier.ts) rounds the lower bound up and upper bound down to include exactly the integer anchors in the requested interval. Both PostgreSQL cases pass with the fractional origin and a boundary just outside the requested distance.
