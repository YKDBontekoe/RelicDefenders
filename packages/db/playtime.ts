import { and, countDistinct, eq, gte, sql } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { Playtime, PlaytimeReport } from '../progression/types';
import * as db from './schema';
import type { Database } from './storage';
import { parseId } from './validation';

const recentDays = 14;
/** Played seconds for one owner on one UTC day. The owner is a player ID resolved by the server. */
export type PlayedTime = { owner: string; day: number; missions: number; headquarters: number };

/**
 * Add a batch of played seconds in one statement. Each owner and day may appear once. Owners are
 * ordered like every other multi-player write, so the foreign key locks cannot deadlock with a trade.
 */
export async function addPlaytime(database: Database, batch: PlayedTime[]) {
  if (!batch.length) return;
  const { playtime } = db;
  const rows = batch
    .map((row) => ({ ...row, owner: parseId(row.owner) }))
    .sort((a, b) => (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : a.day - b.day));
  await database
    .insert(playtime)
    .values(rows)
    .onConflictDoUpdate({
      target: [playtime.owner, playtime.day],
      set: {
        missions: sql`${playtime.missions} + excluded.missions`,
        headquarters: sql`${playtime.headquarters} + excluded.headquarters`,
      },
    });
}

async function summary(database: Database, today: number, owner?: string) {
  const { playtime } = db;
  const mine = owner === undefined ? undefined : eq(playtime.owner, owner);
  const sum = (column: PgColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);
  const first = today - recentDays + 1;
  const [[total], rows] = await Promise.all([
    database
      .select({
        missions: sum(playtime.missions),
        headquarters: sum(playtime.headquarters),
        players: countDistinct(playtime.owner),
      })
      .from(playtime)
      .where(mine),
    database
      .select({
        day: playtime.day,
        seconds: sql<number>`sum(${playtime.missions} + ${playtime.headquarters})`.mapWith(Number),
      })
      .from(playtime)
      .where(and(mine, gte(playtime.day, first)))
      .groupBy(playtime.day),
  ]);
  const days = Array.from({ length: recentDays }, () => 0);
  for (const { day, seconds } of rows) if (day <= today) days[day - first] = seconds;
  return { ...total, days };
}

/** One player's lifetime seconds and recent days across both realms. Zero for someone who never played. */
export async function ownPlaytime(database: Database, id: string, today: number): Promise<Playtime> {
  const { missions, headquarters, days } = await summary(database, today, parseId(id));
  return { missions, headquarters, days };
}

/** Totals only. No name, ID or per-player amount leaves this query. */
export async function sharedPlaytime(database: Database, today: number): Promise<PlaytimeReport['everyone']> {
  return summary(database, today);
}
