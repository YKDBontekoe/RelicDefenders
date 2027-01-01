# Relic Defenders glossary

Use the [player handbook](Players.md) for what to do in the game and [Architecture](Architecture.md) for where a rule lives. These terms connect the labels players see with names in the code.

## On the battlefield

- **Heartstone.** An objective the party defends. Losing any one ends the defense, even if the last enemy falls on the same [simulation tick](Simulation.md). Each **lane** traces an approach from an enemy gate to an objective.
- **Preparation and wave.** Preparation is the interval for building and repairs before combat. The first preparation is untimed. **Ready** votes to start a wave. **Travel** votes to replace the mission and requires everyone to agree. See [playing together](Players.md#playing-together).
- **Defense Units (DU).** The party's shared capacity for defenses. [`Snapshot.du`](../packages/sim/views.ts) reports the remaining amount. A surviving permanent defense occupies DU even if its builder leaves. Selling it or losing it in combat frees the capacity.
- **Mana.** Each player's mission resource for construction, upgrades and repairs. A player with enough mana can still be short of shared DU. Both resources stay in the mission.
- **Tell.** The windup before an enemy action. [`Enemy.tell`](../packages/sim/views.ts) counts down in simulation ticks. A [warning](../packages/sim/ai.ts) can mark a wedge, target area or tether. A warning can end without a hit if the cast is interrupted. The [cue ID](Replication.md#protocol-7-and-display-labels) selects the warning shape independently of its text.
- **Mode and activity.** Mode records the player's mission selection. Activity identifies the rules being played. A [Daily challenge](Players.md#choosing-a-mission) can use Campaign rules while awarding Daily credit. An Indoor siege has its own layout and record even when it shares a region's boss.
- **Camp and Headquarters.** Camp is the personal screen for selecting a hero and planning a mission. Headquarters is a shared fortress with training targets, residents and the host's furnishings. Crafting and marketplace orders require a conversation with the right [resident](Players.md#headquarters). Salvaging gear is portable.

## Accounts and builds

- **Account, player and profile.** A session identifies an account, including a guest. An identity link resolves that account to a stable player ID. A profile holds the player's progression in the selected realm. [Linking a guest](Persistence.md#link-a-guest) keeps the player ID. The private login name and public player name serve different purposes.
- **Realm.** Eternal and Seasonal separate rosters, balances, trade and Campaign progress on one server. They share collection and cosmetic unlocks. At [season rollover](Players.md#protect-your-account), Seasonal heroes and owned items move to Eternal.
- **Roster, deck and loadout.** The roster contains the player's heroes. The deck selects up to four for play. A [loadout](../packages/progression/types.ts) records one hero's gear, pet, skills, abilities, defenses and Ultimate. Applying a saved loadout can move gear between heroes.
- **Catalog ID and instance ID.** The catalog ID names a kind of content, such as a weapon category. An instance ID identifies a particular owned item. Two shotguns can share a catalog ID while having different owners, affixes and instance IDs. See [stable IDs](decisions/stable-ids.md).
- **Signature item.** A boss-specific unique drop with a [power](Players.md#powers-of-signature-items) of its own. Some trades require the recipient to have been in the party that earned the item. See [trading rules](Players.md#trading-and-the-marketplace).

## Parties and network state

- **Room, seat and run.** A room hosts a party. A seat is one player's place in it. A run is a single mission with its own run ID and seed. A party can travel to a new run while keeping the room and connections. See [one game process](decisions/one-game-process.md).
- **Invitation and reservation.** An invitation allows someone to request entry. The [admission service](../apps/server/admission.ts) checks eligibility and issues a short-lived seat reservation for connecting. After an unexpected disconnect, a separate grace period lets the same player reclaim a live seat.
- **Tick, snapshot and display frame.** A tick advances the simulation by 1/30 second. The server normally publishes a snapshot every two ticks. The browser draws at display refresh using [WebGPU](decisions/webgpu-only.md). Multiple display frames can show movement between the same two snapshots.
- **Public and private state.** The party shares `Snapshot`. Each player receives their own `PrivateState`, called `pocket` in the browser. It includes personal drops and resident interactions.
- **Baseline and delta.** A baseline is the complete state against which a change is applied. A public delta names its source tick. A private delta relies on ordered delivery to one player. See [replication](Replication.md).
- **Prediction and reconciliation.** The browser previews local movement immediately. When the server acknowledges an input sequence, the browser replays newer commands from the confirmed position. **Interpolation** draws remote motion between received samples. See [prediction](../apps/client/play/prediction.ts).
- **Revision and protocol.** A profile revision orders updates to a save. The [content revision](../scripts/revision.ts) fingerprints shared game code. The [protocol number](../packages/contracts/index.ts) identifies the wire contract. Admission checks both shared code and protocol.

## Loot and settlement

- **Drop and roll.** A drop belongs to one player. Its roll records the reward outcome. Tracking helps locate a drop. Collecting moves it into the activity's [reward rules](../packages/sim/rewards.ts).
- **Protected and banked.** In a risky activity, **Protect** saves one collected item if the player loses or leaves. A checkpoint banks earnings and clears protection. **Extract** secures earnings and ends that player's participation. See [keeping your loot](Players.md#keeping-your-loot).
- **Checkpoint.** In play, a milestone that banks rewards, normally every fifth wave in risky activities. In storage, a checkpoint key identifies a specific grant within a run. Pickups and terminal results also have keys.
- **Staging and settlement.** Staging records the original grant in PostgreSQL for recovery. Settlement applies it to the player's save. A staged grant can still be awaiting settlement. See [staged rewards](decisions/staged-rewards.md).
- **Unwritten and held.** Unwritten grants still need their first successful journal write. Held grants were deferred after a write or application failure. A grant can be both. See [recovery procedures](Operations.md#recovering-pending-rewards).
- **Receipt and claim.** A stored receipt prevents a repeated operation from applying twice. A drop claim prevents the same loot from being credited by a different checkpoint. A room receipt is private feedback to the player.
- **Outbox.** A record committed alongside a save change so the [delivery worker](../apps/server/outbox.ts) can refresh an online player's profile. The browser may still need to reconnect to see that change.
- **Escrow.** Goods or gold reserved for an offer, listing or bid. The [exchange](../packages/db/market.ts) releases them on cancellation or transfers them when the transaction completes.
