# Show the end of an outdoor fight

[Wilderness](../../packages/sim/frontier/wilderness.ts) keeps a defeated group’s empty roster for the normal reset interval. A return trip no longer drops fresh enemies on a cache. A cleared camp, fort, boss or rift gets a public flag. The [map](../../apps/client/play/wayfinding.ts) merges loot pins from the viewer’s private state and drops their routes when the offer expires. The public marker contains no reward or eligibility data. A server restart can repopulate these temporary encounters. The durable per-player receipts still govern collection.

Two simulated players saw [the same cleared storm](../../tests/sim.frontier-wilderness.test.ts), with only the contributor receiving a cache. [Map tests](../../tests/client.frontier-finds.test.ts) check a vanished guide, a spent pin and an unclaimed chest that outlasts the caravan.
