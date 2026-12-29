import { committed, type EconomyObserver } from './economy';
import { and } from 'drizzle-orm';
import { realms } from './schema';
import { saveFormat } from './upgrades';
import type { Action, Profile, Realm } from '../progression/types';
import { inspection } from '../progression/build';
import { applyAction } from '../progression/profile';
import { requireRule } from '../progression/loot';
import {
  context,
  enteredRealm,
  scope,
  fence,
  lockPlayers,
  openProfiles,
  readProfile,
  seen,
  writeProfiles,
  type Database,
} from './storage';
import { parseAction, parseId, parseRealm } from './validation';
import { blocked } from './market';

/** Read the locked profile, creating or reopening the selected realm for the authenticated player. */
export async function profile(database: Database, id: string, realm: Realm) {
  return database.transaction(async (tx) => {
    await fence(tx);
    const [p] = await openProfiles(tx, [id], realm, Date.now());
    return p;
  });
}

/** Return a public build only after checking both directions of blocking. Never initialize a peer save. */
export async function inspect(database: Database, id: string, realm: Realm, targetId: string) {
  return database.transaction(async (tx) => {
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

/** Parse before locking, then apply at most one mutation per player, realm and request UUID. */
export async function act(
  database: Database,
  id: string,
  realm: Realm,
  request: string,
  input: Action,
  observer?: EconomyObserver,
) {
  const action = parseAction(input),
    operation = 'action:' + parseId(request);
  let original: Profile | undefined;
  const result = await database.transaction(async (tx) => {
    await fence(tx);
    const ctx = context(),
      [p] = await openProfiles(tx, [id], realm, ctx.now);
    if (await seen(tx, id, realm, operation)) return p;
    const before = structuredClone(p);
    original = before;
    applyAction(p, action, ctx);
    await writeProfiles(tx, [{ before, after: p }], operation, action.type, { action });
    return p;
  });
  committed(observer, original, result, action.type);
  return result;
}

/** Send the newest report immediately for the results screen. Older entries
 * retain summary statistics so archive filtering never needs a round trip.
 * Only use this projection at the delivery boundary, never for persistence.
 */
export function wireProfile(p: Profile): Profile {
  if (p.mira) {
    const { seed, ...mira } = p.mira;
    p = { ...p, mira };
  }
  if (p.records.length < 2) return p;
  return {
    ...p,
    records: p.records.map((r, index) => {
      if (!index) return r;
      const { deployments, ...stats } = r.stats;
      return { ...r, stats: { ...stats, timeline: [] } };
    }),
  };
}

/** Resolve one retained report in the authenticated player's selected realm.
 * A missing, expired or foreign run has the same response. Never create a save.
 */
export async function report(database: Database, id: string, realm: Realm, run: string) {
  const runId = parseId(run);
  // A single statement reads one committed realm snapshot, without
  // loading heroes, inventory, companions or balances for a chart.
  const [row] = await database
    .select({ state: realms.state })
    .from(realms)
    .where(and(scope(realms, parseId(id), parseRealm(realm)), enteredRealm));
  requireRule(row, 'Report unavailable.');
  saveFormat(row.state);
  const entry = row.state.records.find((record) => record.runId === runId);
  requireRule(entry, 'Report unavailable.');
  return entry;
}
