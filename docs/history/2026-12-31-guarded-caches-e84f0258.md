# Keep the reward earned at a guarded landmark

The [wilderness](../../packages/sim/frontier/wilderness.ts) places a private cache beside a glade or shrine so travelers can still use the landmark. The [patrol](../../packages/content/frontier/encounters.ts) depends on the original coordinates. Looking it up again at the pickup could produce no reward and break the claim. Each contributor’s cache now holds the original prize on the server. Only its marker is visible to that player, and the server still checks distance from the marker.

The [encounter tests](../../tests/sim.frontier-wilderness.test.ts) reproduced both failures before the fix. All eleven passed afterward, including a Glade relic and a Scout satchel collected once each and rejected out of reach.
