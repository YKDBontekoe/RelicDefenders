import { FrontierStore } from './frontier';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Pool } from 'pg';
import type { Action, Realm, SocialAction } from '../progression/types';
import * as accounts from './accounts';
import * as profiles from './profiles';
import * as settlement from './settlement';
import * as rankings from './rankings';
import * as playtime from './playtime';
import * as social from './social';
import * as events from './events';
import * as db from './schema';
import { activeSeason, connect, schemaLock, type Database } from './storage';
import { merchantTotals, type EconomyObserver } from './economy';
import { rollSeason } from './season';

export type { QueuedReward } from './settlement';
export type { PlayedTime } from './playtime';
import type { QueuedReward } from './settlement';

/**
 * Transactional entry point for identities, profiles, settlement and trading. The caller owns the
 * connection pool and must migrate before accepting game traffic.
 */
export class GameStore {
  readonly db: Database;
  readonly frontier: FrontierStore;
  constructor(
    readonly pool: Pool,
    private readonly observe?: EconomyObserver,
  ) {
    this.db = connect(pool);
    this.frontier = new FrontierStore(this.db, observe);
  }
  merchantTotals() {
    return merchantTotals(this.db);
  }
  async migrate() {
    // Hold a connection-level lock across Drizzle's internally managed transaction.
    const client = await this.pool.connect();
    try {
      await client.query('select pg_advisory_lock($1)', [schemaLock]);
      const connection = connect(client);
      await migrate(connection, {
        migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)),
      });
      await connection.insert(db.seasons).values({ name: 'First Light', active: true }).onConflictDoNothing();
    } finally {
      try {
        await client.query('select pg_advisory_unlock($1)', [schemaLock]);
      } finally {
        client.release();
      }
    }
  }
  async identify(authId: string, name?: string, registered = false) {
    return accounts.identify(this.db, authId, name, registered);
  }
  /** Advance the player's account-wide patch sequence and return its previous value. */
  async claimPatch(authId: string, player: string, sequence: number) {
    return accounts.claimPatch(this.db, authId, player, sequence);
  }
  /** Move the identity reference, not the inventory. Duplicate callbacks succeed.
   * Neither account can silently overwrite another player's existing progress. */
  async link(guestAuth: string, newAuth: string) {
    return accounts.link(this.db, guestAuth, newAuth);
  }
  async profile(id: string, realm: Realm) {
    return profiles.profile(this.db, id, realm);
  }
  async report(id: string, realm: Realm, run: string) {
    return profiles.report(this.db, id, realm, run);
  }
  /** Read one Daily board as this player sees it. */
  async dailyRankings(id: string, realm: Realm, query: rankings.BoardQuery) {
    return rankings.dailyRankings(this.db, id, realm, query);
  }
  async addPlaytime(batch: playtime.PlayedTime[]) {
    return playtime.addPlaytime(this.db, batch);
  }
  async ownPlaytime(id: string, today: number) {
    return playtime.ownPlaytime(this.db, id, today);
  }
  async sharedPlaytime(today: number) {
    return playtime.sharedPlaytime(this.db, today);
  }
  async inspect(id: string, realm: Realm, targetId: string) {
    return profiles.inspect(this.db, id, realm, targetId);
  }
  async act(id: string, realm: Realm, request: string, input: Action) {
    return profiles.act(this.db, id, realm, request, input, this.observe);
  }
  /** Queue the server's original roll before applying it. A duplicate delivery
   * cannot replace a prior roll with a different payload. */
  async stageRewards(batch: QueuedReward[]) {
    return settlement.stageRewards(this.db, batch);
  }
  async pendingRewards() {
    return settlement.pendingRewards(this.db);
  }
  async settle(id: string, realm: Realm, incoming: db.RecordedReward) {
    return settlement.settle(this.db, id, realm, incoming, this.observe);
  }
  async social(id: string, realm: Realm) {
    return (await this.status(id, realm)).social;
  }
  /** Camp clients do not have a room socket. Only attach their own profile
   * when another session, counterparty or expired listing has changed it. */
  async status(id: string, realm: Realm, revision?: number) {
    return social.status(this.db, id, realm, revision);
  }
  /** Only version invalidations leave the transactional outbox. The recipient
   * reloads their own profile from PostgreSQL, never a counterparty's payload. */
  async pendingEvents(limit = 128, offset = 0) {
    return events.pendingEvents(this.db, limit, offset);
  }
  async published(ids: string[]) {
    return events.published(this.db, ids);
  }
  /** Keep spent receipts and ledgers. Remove only delivered notices and
   * expired messages and Daily results, and settle idle auctions even without a status request. */
  async maintenance(now = Date.now()) {
    return events.maintenance(this.db, now);
  }
  async interact(id: string, realm: Realm, request: string, input: SocialAction) {
    return social.interact(this.db, id, realm, request, input);
  }
  async season() {
    return this.db.transaction(activeSeason);
  }
  async rollover(season: string, next?: string) {
    return this.db.transaction((tx) => rollSeason(tx, season, next));
  }
}
