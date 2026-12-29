# Keep live rooms in one authoritative game process

**Status** · In use

## Decision

Run one Node.js game process for a deployment. It handles HTTP admission, Colyseus rooms, the simulation and reward queues. The [hosting stack](../Operations.md) also uses PostgreSQL for durable records, Redis for presence and separate services for public files and HTTPS.

## Why

[Room ownership](../../apps/server/rooms.ts) lives in memory. The `rooms` map resolves room IDs and `active` identifies each player's room. Admission, reconnect and resident service checks consult that same state. A player who loses a connection can request a new reservation while their hero and towers remain in the mission. The [server](../../apps/server/index.ts) uses Redis to tell friends who is online. That heartbeat carries no seat ownership or mission state.

## Consequences

Each game process can host many parties. Starting a second copy against the same databases would give each copy a different view of active players and outstanding work. Scaling out would require coordinated admission, room routing, reconnects and exclusive ownership of pending work.

A restart ends live missions. Drain admissions, let combat finish and check [pending saves](../Operations.md#recovering-pending-rewards) before stopping. [Staged rewards](staged-rewards.md) can survive even when the room disappears. The [room tests](../../tests/server.rooms.test.ts) exercise seat ownership, reconnect, travel and drain behavior.
