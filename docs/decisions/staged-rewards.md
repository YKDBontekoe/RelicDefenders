# Stage the original reward before crediting it

**Status** · In use

## Decision

Send each grant from the [simulation](../../packages/sim/rewards.ts) to an [ordered queue](../../apps/server/settlements.ts) for its player and realm. Stage the original payload in PostgreSQL. Apply it in a second transaction that removes the pending row, credits the profile and records the checkpoint, receipt and outbox event together.

## Why

A room can disappear after a roll. The database can also commit a grant just before the connection fails. Keeping the original roll makes recovery independent of the live mission. In [GameStore](../../packages/db/index.ts), a duplicate insert leaves the recorded roll intact. A receipt prevents crediting the same checkpoint twice. A separate claim protects each drop even if a later grant includes it again.

## Consequences

- Before staging succeeds, a crash can lose the unconfirmed grant. Check the unwritten count before shutdown.
- After staging, a failed settlement rolls back the pending row deletion. Startup can replay it. Transient errors retry. A permanent application error holds work for that player and realm.
- After commit, a lost notification can delay what the player sees. Refresh the profile or retry delivery. Issuing another grant risks a duplicate award.

Staging adds a database write and lets the server recover grants independently of the room. The room keeps secured totals at their last confirmed values while writes are outstanding. See [recovery procedures](../Operations.md#recovering-pending-rewards), [queue tests](../../tests/server.settlements.test.ts) and [database replay tests](../../tests/progress.recovery.test.ts).
