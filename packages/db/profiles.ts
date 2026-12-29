import type { Action, Realm } from '../progression/types';
import { inspection } from '../progression/build';
import { applyAction } from '../progression/profile';
import { requireRule } from '../progression/loot';
import {
  context,
  fence,
  lockPlayers,
  openProfiles,
  readProfile,
  seen,
  writeProfiles,
  type Database,
} from './storage';
import { parseAction, parseId } from './validation';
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
export async function act(database: Database, id: string, realm: Realm, request: string, input: Action) {
  const action = parseAction(input),
    operation = 'action:' + parseId(request);
  return database.transaction(async (tx) => {
    await fence(tx);
    const ctx = context(),
      [p] = await openProfiles(tx, [id], realm, ctx.now);
    if (await seen(tx, id, realm, operation)) return p;
    const before = structuredClone(p);
    applyAction(p, action, ctx);
    await writeProfiles(tx, [{ before, after: p }], operation, action.type, { action });
    return p;
  });
}
