import { committed, type EconomyObserver } from './economy';
import { and, eq } from 'drizzle-orm';
import type { Profile, Realm } from '../progression/types';
import { applyReward } from '../progression/profile';
import { requireRule } from '../progression/loot';
import { recordDaily } from './rankings';
import * as db from './schema';
import { context, fence, openProfiles, seen, writeProfiles, type Database } from './storage';
import { parseId, parseRealm } from './validation';

/**
 * Durable settlement input. Keep the original roll with the realm and season in which it was earned
 * so recovery cannot credit a later season.
 */
export type QueuedReward = { realm: Realm; season: string; reward: db.RecordedReward };
/** Queue the server's original roll before applying it. A duplicate delivery
 * cannot replace a prior roll with a different payload. */
export async function stageRewards(database: Database, batch: QueuedReward[]) {
  if (!batch.length) return;
  await database.transaction(async (tx) => {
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

/** Recover staged grants in durable insertion order. Reject mismatched keys before replay. */
export async function pendingRewards(database: Database) {
  const records = await database.select().from(db.pendingRewards).orderBy(db.pendingRewards.sequence);
  return records.map(({ owner, realm, season, reward, run, checkpoint }) => {
    requireRule(
      owner === reward.playerId && run === reward.config.runId && checkpoint === reward.key,
      'Inconsistent reward queue.',
    );
    return { realm: parseRealm(realm), season, reward };
  });
}

/** Settle one checkpoint and its unclaimed drops atomically. A failed write restores the pending row. */
export async function settle(
  database: Database,
  id: string,
  realm: Realm,
  incoming: db.RecordedReward,
  observer?: EconomyObserver,
) {
  requireRule(id === incoming.playerId, 'Invalid reward owner.');
  const run = parseId(incoming.config.runId);
  const operation = 'reward:' + run + ':' + incoming.key;
  let original: Profile | undefined;
  const result = await database.transaction(async (tx) => {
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
    original = before;
    const loot = await recordGrant(tx, p, r, ctx);
    await writeProfiles(tx, [{ before, after: p }], operation, r.result, {
      run,
      key: r.key,
      loot: loot.map((i) => i.id),
    });
    return p;
  });
  committed(observer, original, result, 'reward');
  return result;
}

/** Apply a server grant inside the caller's transaction. The caller locks the profile and checks
 * the operation receipt before entry. Castle cash-out uses this for every participant together. */
export async function recordGrant(
  tx: import('./storage').Tx,
  p: Profile,
  r: db.RecordedReward,
  ctx: ReturnType<typeof context>,
) {
  const id = p.id,
    realm = p.realm,
    run = parseId(r.config.runId);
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
  await recordDaily(tx, p, reward, ctx.now);
  return loot;
}
