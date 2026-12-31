# Quote the actual wait for a work order

[Builder scheduling](../../apps/client/play/builderSchedule.ts) estimates when each queued job will finish using the current workers and the server clock. The [placement prompt](../../apps/client/ui/castle/build.tsx) covers the whole staged line. [Repair quotes](../../apps/client/ui/castle/repairs.tsx) include unfinished work ahead of the order and parallel handoffs. A move has no construction timer. An estimate can change after a hire or a change to the queue. Only the [simulation](../../packages/sim/frontier/work.ts) activates a piece.

The [builder tests](../../tests/client.frontier-builders.test.ts) matched the finish times after reprioritizing a pillar and hiring a third worker. Two repairs behind three construction jobs finished in the predicted second. No quote changes the underlying queue.
