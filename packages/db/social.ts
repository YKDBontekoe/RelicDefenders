import { and, eq, lte, sql } from 'drizzle-orm';
import type { Realm, SocialAction } from '../progression/types';
import * as db from './schema';
import { enteredRealm, fence, marketLock, openProfiles, scope, seen, type Database } from './storage';
import { parseId, parseRealm, parseSocial } from './validation';
import { exchange, getSocial, reclaimExpired } from './market';

/** Camp clients do not have a room socket. Only attach their own profile
 * when another session, counterparty or expired listing has changed it. */
export async function status(database: Database, id: string, realm: Realm, revision?: number) {
  return database.transaction(async (tx) => {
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

/** Serialize social changes and reclaim expired escrow before applying an unspent request. */
export async function interact(
  database: Database,
  id: string,
  realm: Realm,
  request: string,
  input: SocialAction,
) {
  const action = parseSocial(input),
    operation = 'social:' + id + ':' + parseId(request);
  return database.transaction(async (tx) => {
    parseRealm(realm);
    parseId(id);
    await fence(tx, true);
    const now = Date.now();
    await reclaimExpired(tx, realm, now);
    if (!(await seen(tx, id, realm, operation))) await exchange(tx, id, realm, operation, action, now);
    return getSocial(tx, id, realm);
  });
}
