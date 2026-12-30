import { and, asc, count, desc, eq, exists, inArray, isNull, lte, notInArray, or, sql } from 'drizzle-orm';
import { ModeId } from '../content/ids';
import { requireRule } from '../progression/loot';
import type { DailyPlace, DailyRankings, DailyStandings, Profile, Realm } from '../progression/types';
import * as db from './schema';
import { activeSeason, type Database, type Tx } from './storage';
import { parseId, parseRealm } from './validation';

const boardLimit = 50;
const partyOf = (r: db.RecordedReward) => Math.min(4, Math.max(1, r.peakParty ?? 1, r.partySize));
const today = (now: number) => Math.floor(now / 86400000);

/** Browse a recent day, or find the board on which one of the viewer's own runs was recorded. */
export type BoardQuery = { run: string } | { day?: number; difficulty?: number; party?: number };
interface Board {
  realm: Realm;
  season: string;
  day: number;
  difficulty: number;
  party: number;
}

/**
 * Keep a Daily victory only when it beats the player's saved time. Call inside the settlement
 * transaction after its duplicate check. The run's seed is its UTC day, so a clear after midnight
 * still counts for the day it began. The largest group decides the board, so helpers cannot leave
 * before the finale to turn a party run into a solo record.
 */
export async function recordDaily(tx: Tx, p: Profile, r: db.RecordedReward, now: number) {
  const { mode, seed: day, difficulty, runId: run } = r.config;
  if (mode !== ModeId.DailyChallenge || r.result !== 'victory') return;
  if (day > today(now) || r.seconds < 1) return;
  const scores = db.dailyScores;
  const { seconds } = r;
  const party = partyOf(r);
  await tx
    .insert(scores)
    .values({ owner: p.id, realm: p.realm, season: p.season, day, difficulty, party, seconds, run })
    .onConflictDoUpdate({
      target: [scores.owner, scores.realm, scores.season, scores.day, scores.difficulty, scores.party],
      set: { seconds, run, created: new Date(now) },
      setWhere: sql`${scores.seconds} > ${seconds}`,
    });
}

async function ownRun(tx: Tx, id: string, realm: Realm, run: string): Promise<Board> {
  const { checkpoints, dailyScores: scores, runs } = db;
  const rows = await tx
    .select({ reward: checkpoints.reward, season: runs.season })
    .from(checkpoints)
    .innerJoin(runs, eq(runs.id, checkpoints.run))
    .where(
      and(
        eq(checkpoints.owner, id),
        eq(checkpoints.realm, realm),
        eq(checkpoints.run, parseId(run)),
        sql`${checkpoints.reward}->>'result' = 'victory'`,
      ),
    );
  const [found] = rows;
  requireRule(found?.reward.config.mode === ModeId.DailyChallenge, 'Daily result unavailable.');
  const { reward, season } = found;
  const { seed: day, difficulty } = reward.config;
  const party = partyOf(reward);
  const board = { realm, season, day, difficulty, party };
  const [score] = await tx
    .select({ day: scores.day })
    .from(scores)
    .where(and(onBoard(board), eq(scores.owner, id)));
  requireRule(score, 'Daily result unavailable.');
  return board;
}

function onBoard({ realm, season, day, difficulty, party }: Board) {
  const scores = db.dailyScores;
  return and(
    eq(scores.realm, realm),
    eq(scores.season, season),
    eq(scores.day, day),
    eq(scores.difficulty, difficulty),
    eq(scores.party, party),
  );
}

/** Rank only the players this viewer may see. Keep the viewer's own row when it misses the cut. */
async function standings(tx: Tx, id: string, audience: ReturnType<typeof and>): Promise<DailyStandings> {
  const scores = db.dailyScores;
  const ranked = tx
    .select({
      owner: scores.owner,
      name: db.players.name,
      seconds: scores.seconds,
      rank: sql<number>`rank() over (order by ${scores.seconds})`.mapWith(Number).as('place'),
      position:
        sql<number>`row_number() over (order by ${scores.seconds}, ${scores.created}, ${scores.owner})`
          .mapWith(Number)
          .as('position'),
      total: sql<number>`count(*) over ()`.mapWith(Number).as('total'),
    })
    .from(scores)
    .innerJoin(db.players, eq(db.players.id, scores.owner))
    .where(audience)
    .as('ranked');
  const rows = await tx
    .select()
    .from(ranked)
    .where(or(lte(ranked.position, boardLimit), eq(ranked.owner, id)))
    .orderBy(asc(ranked.position));
  const places = rows.map(({ rank, name, seconds, owner, position }) => ({
    position,
    place: { rank, name, seconds, you: owner === id } satisfies DailyPlace,
  }));
  return {
    total: rows[0]?.total ?? 0,
    places: places.filter((row) => row.position <= boardLimit).map((row) => row.place),
    mine: places.find((row) => row.place.you)?.place,
  };
}

/**
 * Read one board for the signed-in player. Without a choice, open the board they improved last.
 * Friends include guests. Everyone lists registered players. Blocks in either direction hide both.
 */
export async function dailyRankings(
  database: Database,
  id: string,
  realm: Realm,
  query: BoardQuery,
  now = Date.now(),
): Promise<DailyRankings> {
  parseId(id);
  parseRealm(realm);
  const scores = db.dailyScores;
  return database.transaction(
    async (tx) => {
      let board: Board;
      if ('run' in query) board = await ownRun(tx, id, realm, query.run);
      else {
        const day = query.day ?? today(now);
        requireRule(day <= today(now) && day >= today(now) - 1, 'Choose today or yesterday.');
        const season = realm === 'eternal' ? 'eternal' : await activeSeason(tx);
        board = { realm, season, day, difficulty: query.difficulty ?? 0, party: query.party ?? 1 };
      }
      const played = await tx
        .select({ difficulty: scores.difficulty, party: scores.party })
        .from(scores)
        .where(
          and(
            eq(scores.owner, id),
            eq(scores.realm, realm),
            eq(scores.season, board.season),
            eq(scores.day, board.day),
          ),
        )
        .orderBy(desc(scores.created))
        .limit(boardLimit);
      if (!('run' in query) && query.difficulty === undefined && query.party === undefined && played[0])
        Object.assign(board, played[0]);
      const edges = await tx
        .select()
        .from(db.relations)
        .where(or(eq(db.relations.owner, id), eq(db.relations.target, id)));
      const blocked = edges
        .filter((e) => e.state === 'blocked')
        .map((e) => (e.owner === id ? e.target : e.owner));
      const friends = edges
        .filter((e) => e.state === 'accepted' && e.owner === id && !blocked.includes(e.target))
        .map((e) => e.target);
      const registered = tx
        .select({ one: sql`1` })
        .from(db.identities)
        .where(
          and(
            eq(db.identities.player, scores.owner),
            eq(db.identities.linked, true),
            isNull(db.identities.convertedTo),
          ),
        );
      const [login] = await tx
        .select({ total: count() })
        .from(db.identities)
        .where(
          and(
            eq(db.identities.player, id),
            eq(db.identities.linked, true),
            isNull(db.identities.convertedTo),
          ),
        );
      const { day, difficulty, party } = board;
      return {
        day,
        difficulty,
        party,
        listed: login.total > 0,
        played,
        friends: await standings(tx, id, and(onBoard(board), inArray(scores.owner, [id, ...friends]))),
        everyone: await standings(
          tx,
          id,
          and(
            onBoard(board),
            exists(registered),
            blocked.length ? notInArray(scores.owner, blocked) : undefined,
          ),
        ),
      };
    },
    // Both audiences and the viewer's own place must describe the same moment.
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  );
}
