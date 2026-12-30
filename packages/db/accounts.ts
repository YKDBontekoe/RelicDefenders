import { and, eq, isNull, sql } from 'drizzle-orm';
import { requireRule, RuleError } from '../progression/loot';
import * as db from './schema';
import { authLock, ensureIdentity, type Database } from './storage';
import { parseId } from './validation';

async function markLinked(database: Database, authId: string) {
  await database.update(db.identities).set({ linked: true }).where(eq(db.identities.authId, authId));
}
/** Resolve an active login under the identity lock. Converted guests must sign in again.
 * Registered logins from before the linked flag gain it on their next visit. */
export async function identify(database: Database, authId: string, name?: string, registered = false) {
  const [existing] = await database.select().from(db.identities).where(eq(db.identities.authId, authId));
  if (existing) {
    requireRule(!existing.convertedTo, 'Guest upgraded. Sign in with the linked account.');
    if (registered && !existing.linked) await markLinked(database, authId);
    return existing.player;
  }
  const player = await database.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${authLock})`);
    return ensureIdentity(tx, authId, name);
  });
  if (registered) await markLinked(database, authId);
  return player;
}
/** Lock the active mapping and player together. Only the first tab to claim
 * a release receives a lower sequence, even across a guest conversion. */
export async function claimPatch(database: Database, authId: string, player: string, sequence: number) {
  const id = parseId(player);
  requireRule(Number.isInteger(sequence) && sequence > 0 && sequence <= 2_147_483_647, 'Invalid patch.');
  return database.transaction(async (tx) => {
    const [row] = await tx
      .select({ seen: db.players.lastPatch })
      .from(db.identities)
      .innerJoin(db.players, eq(db.identities.player, db.players.id))
      .where(and(eq(db.identities.authId, authId), isNull(db.identities.convertedTo), eq(db.players.id, id)))
      .for('update');
    if (!row) throw new RuleError('Your account has changed. Refresh this page.', 409, 'REFRESH');
    if (row.seen < sequence)
      await tx.update(db.players).set({ lastPatch: sequence }).where(eq(db.players.id, id));
    return row.seen;
  });
}
/** Move the identity reference, not the inventory. Duplicate callbacks succeed.
 * Neither account can silently overwrite another player's existing progress. */
export async function link(database: Database, guestAuth: string, newAuth: string) {
  requireRule(guestAuth !== newAuth && !!guestAuth && !!newAuth, 'Invalid identity transfer.');
  return database.transaction(async (tx) => {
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
    await tx.insert(db.identities).values({ authId: newAuth, player, linked: true });
    return player;
  });
}
