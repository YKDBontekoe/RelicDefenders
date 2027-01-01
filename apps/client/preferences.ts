import type { RunChoice } from '../../packages/contracts';
import { indoorMaps, indoorSiege, maps, modes, modifiers } from '../../packages/content';
import { ModeId } from '../../packages/content/ids';
import { codex, type Profile, type Realm } from '../../packages/progression';

// The original realm preference is plain text. A browser can block local
// storage even when the session cookie and server-side save are available.
export function preferredRealm(): Realm {
  try {
    return localStorage.getItem('rd.realm') === 'seasonal' ? 'seasonal' : 'eternal';
  } catch {
    return 'eternal';
  }
}
export function rememberRealm(realm: Realm) {
  try {
    localStorage.setItem('rd.realm', realm);
  } catch {
    // The active realm remains valid in this tab.
  }
}

// Browser preferences are optional. A blocked or full storage area must never
// prevent the player from opening a screen or receiving an updated profile.
// Retain a small number of failed writes for this tab, including the initial
// Codex baseline. Otherwise every return to the Codex would clear all badges.
const pending = new Map<string, string>();
export function readPreference(key: string): unknown {
  try {
    return JSON.parse(pending.get(key) ?? localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}
export function writePreference(key: string, value: unknown) {
  const serialized = JSON.stringify(value);
  try {
    localStorage.setItem(key, serialized);
    pending.delete(key);
  } catch {
    if (pending.size >= 12 && !pending.has(key)) pending.delete(pending.keys().next().value!);
    pending.set(key, serialized);
  }
}

/** The mission schema's limit, Rift 10000. */
const highestDifficulty = 10005;
const missionKey = (p: Profile) => 'rd.mission.last.1.' + p.realm + '.' + p.id;
const index = (value: unknown, count: number): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < count;
/** Keep the setup of the last mission launched here, separately for each player and realm. */
export function rememberMission(p: Profile, { mode, map, difficulty, modifiers }: RunChoice) {
  writePreference(missionKey(p), { mode, map, difficulty, modifiers });
}
/** Read the saved setup, or nothing if a later version no longer offers it. */
export function lastMission(p: Profile): Omit<RunChoice, 'scaling'> | undefined {
  const saved = readPreference(missionKey(p)) as Partial<RunChoice> | null;
  if (!saved || typeof saved !== 'object') return;
  const { mode, map, difficulty, modifiers: rules } = saved;
  if (!index(mode, modes.length) || mode === ModeId.Headquarters) return;
  if (!index(map, mode === indoorSiege ? indoorMaps.length : maps.length)) return;
  if (!index(difficulty, highestDifficulty + 1)) return;
  if (!Array.isArray(rules) || !rules.every((id) => index(id, modifiers.length))) return;
  return { mode, map, difficulty, modifiers: [...new Set(rules)] };
}

const collectionKey = (p: Profile) => 'rd.codex.seen.1.' + p.id;
const entries = new Set(codex.map((d) => d.id));
export function seenDiscoveries(p: Profile) {
  const saved = readPreference(collectionKey(p));
  return new Set<string>(
    (Array.isArray(saved) ? saved : (p.collection ?? p.discovered)).filter((id) => entries.has(id)),
  );
}

// Establish the baseline at login, before any new discoveries. The collection
// is shared across realms, just like the Codex itself.
export function initializeCollection(p: Profile) {
  if (!Array.isArray(readPreference(collectionKey(p))))
    writePreference(collectionKey(p), p.collection ?? p.discovered);
}
export function markDiscovery(p: Profile, id: string) {
  const seen = seenDiscoveries(p);
  if ((p.collection ?? p.discovered).includes(id) && entries.has(id)) {
    seen.add(id);
    writePreference(collectionKey(p), [...seen]);
  }
  return seen;
}
