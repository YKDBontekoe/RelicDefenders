import { eq, sql } from 'drizzle-orm';
import { requireRule } from '../progression/loot';
import * as db from './schema';
import { authLock, ensureIdentity, type Database } from './storage';

/** Resolve an active login under the identity lock. Converted guests must sign in again. */
export async function identify(database: Database, authId: string, name?: string) {
  const [existing] = await database.select().from(db.identities).where(eq(db.identities.authId, authId));
  if (existing) {
    requireRule(!existing.convertedTo, 'Guest upgraded. Sign in with the linked account.');
    return existing.player;
  }
  return database.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${authLock})`);
    return ensureIdentity(tx, authId, name);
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
    await tx.insert(db.identities).values({ authId: newAuth, player });
    return player;
  });
}
