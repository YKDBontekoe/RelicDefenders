# Architecture

The browser sends player choices to [one Node.js game process](decisions/one-game-process.md) through one HTTPS origin. The server owns party membership, combat and spending. A restart ends live missions. PostgreSQL keeps accounts, saves and staged rewards. Redis tracks who is online.

```mermaid
flowchart LR
  subgraph Game["Game process"]
    API["Fastify"] -->|reserve seat| Room["Colyseus room"]
    Room <-->|commands and state| Mission["Mission"]
    Room -->|reward grants| Queue["SettlementQueue"]
    Queue --> Store["GameStore"]
    API --> Store
    Outbox["Outbox worker"] -->|private refresh| Room
  end
  Client["Preact + WebGPU"] <-->|HTTPS| API
  Client <-->|WebSocket| Room
  API <--> Redis[("Redis")]
  Store <--> DB[("PostgreSQL")]
  DB -->|committed revisions| Outbox
```

## Where a rule belongs

| Layer                                             | Responsibility                                                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| [Client](Client.md)                               | Preact screens, input, prediction and [WebGPU presentation](decisions/webgpu-only.md).                                              |
| [Server](../apps/server/index.ts)                 | [Authentication](../apps/server/auth.ts), admission, room ownership and message delivery.                                           |
| [Contracts](../packages/contracts/index.ts)       | Room messages, protocol version and [patches](../packages/contracts/patch.ts) for the [simulation views](../packages/sim/views.ts). |
| [Content](../packages/content/index.ts)           | Catalogs with [stable IDs](decisions/stable-ids.md) and shared [battlefield layouts](../packages/content/layout.ts).                |
| [Simulation](Simulation.md)                       | Authoritative movement, placement, combat and loot rolls.                                                                           |
| [Progression](../packages/progression/profile.ts) | Build, inventory and reward rules without database or network access.                                                               |
| [Database](Persistence.md)                        | Transactions, migrations, ledger entries, trade escrow and replay protection.                                                       |

## From sign-in to a saved reward

1. **Enter a realm.** The [client store](../apps/client/store.ts) calls `POST /api/session`. The server resolves the authenticated account to a player and loads the selected realm's profile. [Upgrading a guest](Persistence.md#link-a-guest) links a new login to that same player.
2. **Join a party.** The [client](../apps/client/net.ts) requests a seat through `/api/admit`. The server checks the protocol, [content revision](../scripts/revision.ts) and eligibility. The [room](../apps/server/rooms.ts) rechecks identity and reservation on the socket. For a new player, it passes a [combat build](../packages/progression/build.ts) to the mission. A reconnect resumes the reserved seat. Travel requires unanimous approval and a fresh [Campaign access](../packages/progression/campaign.ts) check across the party.
3. **Resolve a shot.** The [mission](../packages/sim/index.ts) consumes sequenced input at 30 Hz. The room normally sends [updates](Replication.md) at 15 Hz, with separate baselines for the shared world and each player's private state. At display refresh the browser predicts local motion and interpolates remote actors. Damage feedback waits for server confirmation.
4. **Bank the drop.** The room drains grants into a [queue](../apps/server/settlements.ts) ordered by player and realm. [Staging the original roll](decisions/staged-rewards.md) lets recovery finish after a restart. Settlement commits the profile, checkpoint, receipt and outbox event together. The [outbox worker](../apps/server/outbox.ts) refreshes affected seats. Camp clients poll `/api/status` for newer revisions.

Forge requests use `/api/act`. Trades and marketplace orders use `/api/social`. The server checks resident access where required. [GameStore](../packages/db/index.ts) rechecks ownership and balances inside the transaction. Reuse the request ID on retries to prevent a second charge.

## Loot and economy

The [live mission factory](../apps/server/mission.ts) creates a secret for each attempt, including Daily. Only this process holds the key. [Named streams](../packages/sim/streams.ts) separate combat and spawning from equipment, side rewards and carrier selection. The browser receives the common battlefield seed and individual samples for its own previews. Each player's private drop fixes the eligible party, region, level, target, pity, Sense and strength. Clients cannot submit a roll or a price.

The [economy configuration](../packages/progression/economy.ts) supplies the numeric rules and pure formulas for the simulation, progression, map estimates and [balance study](Balance.md). The simulation imports this file through a narrow exception in the [import policy](../scripts/quality/architecture.mjs). It cannot import profile mutations. [Mira](../packages/progression/mira.ts) owns quotes, reservations and sales. [Recycling](../packages/progression/recycle.ts) checks deck upgrades, rules and batch eligibility. The database locks the current profile before settling [saved rewards](Persistence.md) or spending balances. Forge work and market transactions require the correct resident. Portable salvage and loot preferences use the same validated action path.

## Making a change

Start with the [extension recipes](Extending.md) and [import rules](CodeQuality.md#module-boundaries). Review [trust boundaries](Security.md), [compatibility checks](Extending.md#check-compatibility-first) and [CI jobs](CI.md). Before restarting the server, follow the [drain and recovery procedures](Operations.md).
