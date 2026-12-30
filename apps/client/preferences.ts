import { codex, type Profile } from '../../packages/progression';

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
