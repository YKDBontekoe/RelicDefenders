import { and, countDistinct, eq, gte, sql } from 'drizzle-orm';
import { classes } from '../content';
import type { Playtime, PlaytimeReport } from '../progression/types';
import * as db from './schema';
import type { Database } from './storage';
import { parseId } from './validation';

/** Twelve full weeks, the span of the calendar. */
const recentDays = 84;
/** Played seconds for one owner in one place on one UTC day. The owner is a player ID resolved by the server. */
export type PlayedTime = {
  owner: string;
  day: number;
  mode: number;
  map: number;
  /** Hero class ID, or −1 when unknown. */
  hero: number;
  seconds: number;
};

/**
 * Add a batch of played seconds in one statement. Each key may appear once. Owners are ordered like
 * every other multi-player write, so the foreign key locks cannot deadlock with a trade.
 */
export async function addPlaytime(database: Database, batch: PlayedTime[]) {
  if (!batch.length) return;
  const { playtime } = db;
  const rows = batch
    .map((row) => ({ ...row, owner: parseId(row.owner) }))
    .sort(
      (a, b) =>
        (a.owner < b.owner ? -1 : a.owner > b.owner ? 1 : 0) ||
        a.day - b.day ||
        a.mode - b.mode ||
        a.map - b.map ||
        a.hero - b.hero,
    );
  await database
    .insert(playtime)
    .values(rows)
    .onConflictDoUpdate({
      target: [playtime.owner, playtime.day, playtime.mode, playtime.map, playtime.hero],
      set: { seconds: sql`${playtime.seconds} + excluded.seconds` },
    });
}

function streakTo(today: number, played: Set<number>) {
  let day = played.has(today) ? today : today - 1;
  let length = 0;
  while (played.has(day--)) length++;
  return length;
}
/** Sum by day, by place and by class in a single scan. Each row fills only its own grouping. */
async function summary(database: Database, today: number, owner?: string): Promise<Playtime> {
  const { playtime: t } = db;
  const rows = await database
    .select({
      day: sql<number | null>`${t.day}`,
      mode: sql<number | null>`${t.mode}`,
      map: sql<number | null>`${t.map}`,
      hero: sql<number | null>`${t.hero}`,
      seconds: sql<number>`sum(${t.seconds})`.mapWith(Number),
    })
    .from(t)
    .where(owner === undefined ? undefined : eq(t.owner, owner))
    .groupBy(sql`grouping sets ((${t.day}), (${t.mode}, ${t.map}), (${t.hero}))`);
  const result: Playtime = {
    seconds: 0,
    days: Array.from({ length: recentDays }, () => 0),
    activeDays: 0,
    streak: 0,
    places: [],
    classes: classes.map(() => 0),
  };
  const played = new Set<number>();
  for (const { day, mode, map, hero, seconds } of rows) {
    if (day !== null) {
      result.seconds += seconds;
      played.add(day);
      result.first = Math.min(result.first ?? day, day);
      if (seconds > (result.longest?.seconds ?? 0)) result.longest = { day, seconds };
      const index = day - today + recentDays - 1;
      if (index >= 0 && index < recentDays) result.days[index] = seconds;
    } else if (mode !== null && map !== null) result.places.push({ mode, map, seconds });
    else if (hero !== null && hero in result.classes) result.classes[hero] = seconds;
  }
  result.activeDays = played.size;
  result.streak = streakTo(today, played);
  result.places.sort((a, b) => b.seconds - a.seconds);
  return result;
}

/** One player's lifetime summary across both realms. All zero for someone who never played. */
export async function ownPlaytime(database: Database, id: string, today: number): Promise<Playtime> {
  return summary(database, today, parseId(id));
}

/** Totals only. No name, ID or per-player amount leaves this query. */
export async function sharedPlaytime(database: Database, today: number): Promise<PlaytimeReport['everyone']> {
  const { playtime: t } = db;
  const players = (from?: number) =>
    database
      .select({ total: countDistinct(t.owner) })
      .from(t)
      .where(and(from === undefined ? undefined : gte(t.day, from)));
  const [total, [all], [week]] = await Promise.all([summary(database, today), players(), players(today - 6)]);
  return { ...total, players: all.total, activeThisWeek: week.total };
}
