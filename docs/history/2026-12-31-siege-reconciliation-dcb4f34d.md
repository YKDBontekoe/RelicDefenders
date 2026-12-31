# Confirm a siege payment after a lost reply

A dropped database reply could leave a paid party fighting or a repaired core showing its previous health. The [siege writer](../../apps/server/strongholds.ts) now checks the owner's saved estate after an uncertain payment or a checkpoint rejected by the revision fence. Only a higher revision with the same siege ID can replace the active battle. A concurrent scan takes precedence over an older read. Helpers with design drops get the unlocks recorded on their own estates. The profile outbox carries wallet and inventory changes.

The [host](../../apps/server/frontier.ts) confirms a cash-out only when the stored result shows a payout on the requested wave. An unconfirmed write preserves the original error. The [server tests](../../tests/server.siege-recovery.test.ts) exercise real battles with simulated lost replies, rejected requests and overlapping reads. No recovery path submits a second charge or reward.
