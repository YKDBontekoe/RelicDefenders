import { inArray, sql } from 'drizzle-orm';
import { inventory, receipts } from './schema';
import type { Database } from './storage';
import type { Profile } from '../progression/types';

/** Observe a committed, non-duplicate change synchronously. Read-only inputs
 * remain process-local. Telemetry may extract counts, never account data. */
export type EconomyObserver = (before: Readonly<Profile>, after: Readonly<Profile>, kind: string) => void;

/** Invoke only after COMMIT. A failed observer must never turn a purchase into a retry. */
export function committed(
  observer: EconomyObserver | undefined,
  before: Profile | undefined,
  after: Profile,
  kind: string,
) {
  if (!observer || !before) return;
  try {
    observer(before, after, kind);
  } catch {
    // Metrics are lossy. The ledger, receipts and inventory are authoritative.
  }
}

/** Low-frequency retention audit. One read snapshot covers all accounts and realms.
 * Bound the cost of scanning receipts and inventory, even on a large deployment. */
export function merchantTotals(database: Database) {
  return database.transaction(
    async (tx) => {
      await tx.execute(sql.raw("set local statement_timeout = '2s'"));
      const [row] = await tx
        .select({
          merchant_issued: sql<number>`count(*) filter (where ${receipts.kind} = 'unseal')`.mapWith(Number),
          merchant_sold: sql<number>`count(*) filter (where ${receipts.kind} = 'vend')`.mapWith(Number),
          merchant_held:
            sql<number>`(select count(*) from ${inventory} where ${inventory.data} ? 'merchant')`.mapWith(
              Number,
            ),
        })
        .from(receipts)
        .where(inArray(receipts.kind, ['unseal', 'vend']));
      return row;
    },
    { accessMode: 'read only' },
  );
}
