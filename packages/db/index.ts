import { fileURLToPath } from 'node:url';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Pool } from 'pg';
import type { Action, Realm, SocialAction } from '../progression/types';
import { inspection } from '../progression/build';
import { applyAction, applyReward } from '../progression/profile';
import { requireRule } from '../progression/loot';
import type { Reward } from '../sim/types';
import * as db from './schema';
import {
  activeSeason,
  authLock,
  connect,
  context,
  ensureIdentity,
  fence,
  lockPlayers,
  openProfiles,
  readProfile,
  schemaLock,
  seen,
  writeProfiles,
  type Database,
} from './storage';
import { parseAction, parseId, parseRealm, parseSocial } from './validation';
import { blocked, exchange, getSocial, reclaimExpired } from './market';
import { rollSeason } from './season';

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
  async settle(id: string, realm: Realm, r: Reward) {
    requireRule(id === r.playerId, 'Invalid reward owner.');
    const run = parseId(r.config.runId);
    const operation = 'reward:' + run + ':' + r.key;
    return this.db.transaction(async (tx) => {
      await fence(tx);
      const ctx = context(),
        [p] = await openProfiles(tx, [id], realm, ctx.now);
      if (await seen(tx, id, realm, operation)) return p;
      const before = structuredClone(p);
      await tx
        .insert(db.runs)
        .values({ id: run, realm, season: p.season, config: r.config })
        .onConflictDoNothing();
      const [record] = await tx.select().from(db.runs).where(eq(db.runs.id, run));
      requireRule(
        record.realm === realm && record.season === p.season,
        'This run belongs to another realm or season.',
      );
      const loot: Reward['loot'] = [];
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
    return this.db.transaction(async (tx) => {
      parseRealm(realm);
      parseId(id);
      await fence(tx, true);
      await reclaimExpired(tx, realm, Date.now());
      return getSocial(tx, id, realm);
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
