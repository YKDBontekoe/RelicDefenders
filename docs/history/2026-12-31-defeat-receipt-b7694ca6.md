# Recover a siege defeat after a lost reply

The [siege writer](../../apps/server/strongholds.ts) keeps one private request ID for a fallen castle until the siege ends. If a database connection drops after commit, the [store](../../packages/db/frontier.ts) can return the saved ruins on retry before checking the stale estate revision. A fresh ID on every retry used to leave defenders stuck in the saving state. Each emergency repair instalment still gets its own ID.

The [server regression](../../tests/server.castles.test.ts) commits a simulated defeat to a test store and drops its first reply. It checks the retry interval, a single loss record, an unchanged profile and the defender's return to the field. The store stub models a lost reply. The [PostgreSQL tests](../../tests/frontier.postgres.test.ts) cover actual estate receipts and rollback.
