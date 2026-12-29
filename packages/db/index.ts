import { fileURLToPath } from 'node:url';
import { and, eq, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Pool } from 'pg';
import type { Action, Realm, SocialAction } from '../progression/types';
import { inspection } from '../progression/build';
import { applyAction, applyReward } from '../progression/profile';
import { requireRule } from '../progression/loot';
import * as db from './schema';
import {
  activeSeason,
  authLock,
  connect,
  context,
  enteredRealm,
  ensureIdentity,
  fence,
  lockPlayers,
  marketLock,
  openProfiles,
  readProfile,
  schemaLock,
  scope,
  seen,
  writeProfiles,
  type Database,
} from './storage';
import { parseAction, parseId, parseRealm, parseSocial } from './validation';
import { blocked, exchange, getSocial, reclaimExpired } from './market';
import { rollSeason } from './season';

/**
 * Durable settlement input. Keep the original roll with the realm and season in which it was earned
 * so recovery cannot credit a later season.
 */
export type QueuedReward = { realm: Realm; season: string; reward: db.RecordedReward };
/**
 * Transactional entry point for identities, profiles, settlement and trading. The caller owns the
 * connection pool and must migrate before accepting game traffic.
 */
export class GameStore {
  readonly db: Database;
  constructor(readonly pool: Pool) {
    this.db = connect(pool);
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
  async identify(authId: string, name?: string) {
    const [existing] = await this.db.select().from(db.identities).where(eq(db.identities.authId, authId));
    if (existing) {
      requireRule(!existing.convertedTo, 'Guest upgraded. Sign in with the linked account.');
      return existing.player;
    }
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${authLock})`);
      return ensureIdentity(tx, authId, name);
    });
  }
  /** Move the identity reference, not the inventory. Duplicate callbacks succeed.
   * Neither account can silently overwrite another player's existing progress. */
  async link(guestAuth: string, newAuth: string) {
    requireRule(guestAuth !== newAuth && !!guestAuth && !!newAuth, 'Invalid identity transfer.');
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${authLock})`);
      const [old] = await tx
        .select()
        .from(db.identities)
        .where(eq(db.identities.authId, guestAuth))
        .for('update');
      const [target] = await tx
        .select()
        .from(db.identities)
        .where(eq(db.identities.authId, newAuth))
        .for('update');
      if (old?.convertedTo === newAuth && target?.player === old.player) return old.player;
      if (!old && target && !target.convertedTo) return target.player;
      requireRule(!old?.convertedTo, 'Guest already linked.');
      requireRule(
        !target,
        'This sign-in already has progress. Keep the guest or sign out and enter the existing account.',
      );
      const player = old?.player ?? (await ensureIdentity(tx, guestAuth));
      await tx.update(db.identities).set({ convertedTo: newAuth }).where(eq(db.identities.authId, guestAuth));
      await tx.insert(db.identities).values({ authId: newAuth, player });
      return player;
    });
  }
  async profile(id: string, realm: Realm) {
    return this.db.transaction(async (tx) => {
      await fence(tx);
      const [p] = await openProfiles(tx, [id], realm, Date.now());
      return p;
    });
  }
  async inspect(id: string, realm: Realm, targetId: string) {
    return this.db.transaction(async (tx) => {
      await fence(tx);
      const players = await lockPlayers(tx, [id, targetId]);
      requireRule(!(await blocked(tx, id, targetId)), 'Player unavailable.');
      return inspection(
        await readProfile(
          tx,
          players.find((p) => p.id === targetId)!,
          realm,
          Date.now(),
          false,
        ),
      );
    });
  }
  async act(id: string, realm: Realm, request: string, input: Action) {
    const action = parseAction(input),
      operation = 'action:' + parseId(request);
    return this.db.transaction(async (tx) => {
      await fence(tx);
      const ctx = context(),
        [p] = await openProfiles(tx, [id], realm, ctx.now);
      if (await seen(tx, id, realm, operation)) return p;
      const before = structuredClone(p);
      applyAction(p, action, ctx);
      await writeProfiles(tx, [{ before, after: p }], operation, action.type, { action });
      return p;
    });
  }
  /** Queue the server's original roll before applying it. A duplicate delivery
   * cannot replace a prior roll with a different payload. */
  async stageRewards(batch: QueuedReward[]) {
    if (!batch.length) return;
    await this.db.transaction(async (tx) => {
      await fence(tx);
      await tx
        .insert(db.pendingRewards)
        .values(
          batch.map(({ realm, season, reward }) => ({
            owner: parseId(reward.playerId),
            realm: parseRealm(realm),
            season,
            run: parseId(reward.config.runId),
            checkpoint: reward.key,
            reward,
          })),
        )
        .onConflictDoNothing();
    });
  }
  async pendingRewards() {
    const records = await this.db.select().from(db.pendingRewards).orderBy(db.pendingRewards.sequence);
    return records.map(({ owner, realm, season, reward, run, checkpoint }) => {
      requireRule(
        owner === reward.playerId && run === reward.config.runId && checkpoint === reward.key,
        'Inconsistent reward queue.',
      );
      return { realm: parseRealm(realm), season, reward };
    });
  }
  async settle(id: string, realm: Realm, incoming: db.RecordedReward) {
    requireRule(id === incoming.playerId, 'Invalid reward owner.');
    const run = parseId(incoming.config.runId);
    const operation = 'reward:' + run + ':' + incoming.key;
    return this.db.transaction(async (tx) => {
      await fence(tx);
      const ctx = context(),
        [p] = await openProfiles(tx, [id], realm, ctx.now);
      const pending = db.pendingRewards;
      const [queued] = await tx
        .delete(pending)
        .where(
          and(
            eq(pending.owner, id),
            eq(pending.realm, realm),
            eq(pending.run, run),
            eq(pending.checkpoint, incoming.key),
          ),
        )
        .returning();
      if (await seen(tx, id, realm, operation)) return p;
      const r = queued?.reward ?? incoming;
      requireRule(!queued || queued.season === p.season, 'This reward belongs to another season.');
      requireRule(
        id === r.playerId && run === r.config.runId && incoming.key === r.key,
        'Inconsistent reward queue.',
      );
      const before = structuredClone(p);
      await tx
        .insert(db.runs)
        .values({
          id: run,
          realm,
          season: p.season,
          config: { ...r.config, contentRevision: r.contentRevision },
        })
        .onConflictDoNothing();
      const [record] = await tx.select().from(db.runs).where(eq(db.runs.id, run));
      requireRule(
        record.realm === realm && record.season === p.season,
        'This run belongs to another realm or season.',
      );
      requireRule(
        !r.contentRevision ||
          !record.config.contentRevision ||
          r.contentRevision === record.config.contentRevision,
        'This run belongs to another content revision.',
      );
      const loot: db.RecordedReward['loot'] = [];
      if (r.loot.length) {
        const fresh = await tx
          .insert(db.claims)
          .values(r.loot.map((item) => ({ owner: id, realm, run, drop: item.id, checkpoint: r.key })))
          .onConflictDoNothing()
          .returning({ id: db.claims.drop });
        const accepted = new Set(fresh.map((row) => row.id));
        for (const item of r.loot) if (accepted.delete(item.id)) loot.push(item);
      }
      const reward = { ...r, loot };
      await tx.insert(db.checkpoints).values({ owner: id, realm, run, checkpoint: r.key, reward });
      applyReward(p, reward, ctx);
      await writeProfiles(tx, [{ before, after: p }], operation, r.result, {
        run,
        key: r.key,
        loot: loot.map((i) => i.id),
      });
      return p;
    });
  }
  async social(id: string, realm: Realm) {
    return (await this.status(id, realm)).social;
  }
  /** Camp clients do not have a room socket. Only attach their own profile
   * when another session, counterparty or expired listing has changed it. */
  async status(id: string, realm: Realm, revision?: number) {
    return this.db.transaction(async (tx) => {
      parseRealm(realm);
      parseId(id);
      await fence(tx);
      const now = Date.now();
      const expired = (table: typeof db.listings | typeof db.trades) =>
        tx
          .select({ id: table.id })
          .from(table)
          .where(and(eq(table.realm, realm), lte(table.expires, new Date(now))))
          .limit(1);
      if ((await expired(db.listings)).length || (await expired(db.trades)).length) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${marketLock})`);
        // Re-read under the lock. A concurrent poll may already have settled it.
        await reclaimExpired(tx, realm, now);
      }
      const social = await getSocial(tx, id, realm);
      if (revision !== undefined) {
        const [latest] = await tx
          .select({ revision: db.realms.revision })
          .from(db.realms)
          .where(and(scope(db.realms, id, realm), enteredRealm));
        if (latest && latest.revision > revision) {
          const [profile] = await openProfiles(tx, [id], realm, now);
          return { social, profile };
        }
      }
      return { social };
    });
  }
  /** Only version invalidations leave the transactional outbox. The recipient
   * reloads their own profile from PostgreSQL, never a counterparty's payload. */
  async pendingEvents(limit = 128, offset = 0) {
    const e = db.outbox,
      r = db.receipts;
    const rows = await this.db
      .select({ id: e.id, owner: e.owner, realm: e.realm, revision: r.revision, created: e.created })
      .from(e)
      .innerJoin(r, and(eq(e.owner, r.owner), eq(e.realm, r.realm), eq(e.operation, r.operation)))
      .where(isNull(e.published))
      .orderBy(e.created, e.id)
      .limit(limit)
      .offset(offset);
    return rows.map((row) => ({ ...row, realm: parseRealm(row.realm) }));
  }
  async published(ids: string[]) {
    if (!ids.length) return;
    await this.db
      .update(db.outbox)
      .set({ published: new Date() })
      .where(and(inArray(db.outbox.id, ids), isNull(db.outbox.published)));
  }
  /** Keep spent receipts and ledgers. Remove only delivered notices and
   * expired messages, and settle idle auctions even without a status request. */
  async maintenance(now = Date.now()) {
    const day = 86400000;
    await this.db.transaction(async (tx) => {
      await fence(tx, true);
      await reclaimExpired(tx, 'eternal', now);
      await reclaimExpired(tx, 'seasonal', now);
      await tx.delete(db.messages).where(lt(db.messages.created, new Date(now - 30 * day)));
      await tx.delete(db.outbox).where(lt(db.outbox.published, new Date(now - 7 * day)));
    });
  }
  async interact(id: string, realm: Realm, request: string, input: SocialAction) {
    const action = parseSocial(input),
      operation = 'social:' + id + ':' + parseId(request);
    return this.db.transaction(async (tx) => {
      parseRealm(realm);
      parseId(id);
      await fence(tx, true);
      const now = Date.now();
      await reclaimExpired(tx, realm, now);
      if (!(await seen(tx, id, realm, operation))) await exchange(tx, id, realm, operation, action, now);
      return getSocial(tx, id, realm);
    });
  }
  async season() {
    return this.db.transaction(activeSeason);
  }
  async rollover(season: string, next?: string) {
    return this.db.transaction((tx) => rollSeason(tx, season, next));
  }
}
