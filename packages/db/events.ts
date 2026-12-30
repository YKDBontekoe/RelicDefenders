import { and, eq, inArray, isNull, lt } from 'drizzle-orm';
import * as db from './schema';
import { fence, type Database } from './storage';
import { parseRealm } from './validation';
import { reclaimExpired } from './market';

/** Only version invalidations leave the transactional outbox. The recipient
 * reloads their own profile from PostgreSQL, never a counterparty's payload. */
export async function pendingEvents(database: Database, limit = 128, offset = 0) {
  const e = db.outbox,
    r = db.receipts;
  const rows = await database
    .select({ id: e.id, owner: e.owner, realm: e.realm, revision: r.revision, created: e.created })
    .from(e)
    .innerJoin(r, and(eq(e.owner, r.owner), eq(e.realm, r.realm), eq(e.operation, r.operation)))
    .where(isNull(e.published))
    .orderBy(e.created, e.id)
    .limit(limit)
    .offset(offset);
  return rows.map((row) => ({ ...row, realm: parseRealm(row.realm) }));
}

/** Mark delivered invalidations once. Repeating a batch leaves its original timestamps intact. */
export async function published(database: Database, ids: string[]) {
  if (!ids.length) return;
  await database
    .update(db.outbox)
    .set({ published: new Date() })
    .where(and(inArray(db.outbox.id, ids), isNull(db.outbox.published)));
}
/** Keep spent receipts and ledgers. Remove only delivered notices and
 * expired messages and Daily results, and settle idle auctions even without a status request. */
export async function maintenance(database: Database, now = Date.now()) {
  const day = 86400000;
  await database.transaction(async (tx) => {
    await fence(tx, true);
    await reclaimExpired(tx, 'eternal', now);
    await reclaimExpired(tx, 'seasonal', now);
    await tx.delete(db.messages).where(lt(db.messages.created, new Date(now - 30 * day)));
    await tx.delete(db.dailyScores).where(lt(db.dailyScores.day, Math.floor(now / day) - 30));
    await tx.delete(db.outbox).where(lt(db.outbox.published, new Date(now - 7 * day)));
  });
}
