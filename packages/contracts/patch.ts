import type { PrivateState, Snapshot } from '../sim/types';

// Both streams run over the same ordered, reliable room connection. Send full
// baselines to new connections, after resync and when changing maps. Private
// baselines and patches must always be kept per-recipient.
interface Edit {
  set?: Record<string, unknown>;
  drop?: string[];
  sub?: Record<string, Edit>;
  // Arrays are sparse edits by index. Copy retained entities by their previous
  // index if insertion, removal or reordering changed the list's order.
  size?: number;
  reuse?: number[];
}
/**
 * Public snapshot edits relative to a specific simulation tick. A different baseline requires
 * resynchronization.
 */
export interface Patch {
  from: number;
  fields: Edit;
}
/**
 * Edits for one recipient’s ordered private stream. Keep a separate baseline per player and reset it
 * on reconnect or map change.
 */
export type PrivatePatch = Edit;
type Fields = Record<string, unknown>;
const object = (value: unknown): value is Fields => value != null && typeof value === 'object';
function identity(entry: unknown) {
  if (!object(entry)) return;
  const key = entry.id ?? (object(entry.loot) ? entry.loot.id : undefined);
  return typeof key === 'number' || typeof key === 'string' ? key : undefined;
}

// The common case is a short array of unchanged gear, points or counters.
// A lookup table is only built when the first keyed item changes position.
function indices(before: unknown[], after: unknown[]) {
  for (let i = 0; i < Math.min(before.length, after.length); i++) {
    const id = identity(after[i]);
    if (id === undefined || id === identity(before[i])) continue;
    const old = new Map(before.map((v, index) => [identity(v), index]));
    return after.map((v, index) => {
      const key = identity(v);
      return key === undefined ? index : (old.get(key) ?? -1);
    });
  }
  return undefined;
}

function compare(
  edit: Edit | undefined,
  key: string,
  old: unknown,
  value: unknown,
  exists = true,
): Edit | undefined {
  if (exists && Object.is(old, value)) return edit;
  if (exists && object(old) && object(value) && Array.isArray(old) === Array.isArray(value)) {
    const nested = diff(old, value);
    if (!nested) return edit;
    edit ??= {};
    (edit.sub ??= {})[key] = nested;
  } else {
    edit ??= {};
    (edit.set ??= {})[key] = value;
  }
  return edit;
}

function diff(before: object, after: object) {
  let edit: Edit | undefined;
  if (Array.isArray(before) && Array.isArray(after)) {
    const reuse = indices(before, after);
    if (reuse) edit = { reuse };
    else if (before.length !== after.length) edit = { size: after.length };
    for (let i = 0; i < after.length; i++) {
      const origin = reuse ? reuse[i] : i;
      if (origin >= 0 && origin < before.length && Object.is(before[origin], after[i])) continue;
      edit = compare(edit, String(i), before[origin], after[i], origin >= 0 && origin < before.length);
    }
  } else {
    const a = before as Fields,
      b = after as Fields;
    for (const key of Object.keys(b)) edit = compare(edit, key, a[key], b[key], Object.hasOwn(a, key));
    for (const key of Object.keys(a)) {
      if (Object.hasOwn(b, key)) continue;
      edit ??= {};
      (edit.drop ??= []).push(key);
    }
  }
  return edit;
}

// Never mutate a previous snapshot. It may still be used by interpolation or
// a UI component. Unchanged subtrees intentionally retain their old identity.
function merge<T extends object>(before: T, edit: Edit): T {
  let result: object;
  if (Array.isArray(before)) {
    const list = edit.reuse ? edit.reuse.map((index) => before[index]) : before.slice();
    if (edit.size !== undefined) list.length = edit.size;
    result = list;
  } else result = { ...before };
  const fields = result as Fields;
  if (edit.drop) for (const key of edit.drop) delete fields[key];
  if (edit.set)
    for (const key of Object.keys(edit.set)) {
      if (key !== '__proto__') fields[key] = edit.set[key];
    }
  if (edit.sub)
    for (const key of Object.keys(edit.sub)) {
      const prior = fields[key];
      if (!Object.hasOwn(fields, key) || !object(prior)) throw Error('Missing replication baseline');
      fields[key] = merge(prior, edit.sub[key]);
    }
  return result as T;
}

/**
 * Compare two snapshots of the same world. The result always names the previous tick, even when there
 * are no field edits.
 */
export function delta(before: Snapshot, after: Snapshot): Patch {
  return { from: before.tick, fields: diff(before, after) ?? {} };
}
/**
 * Return a new snapshot sharing unchanged subtrees. Returns null on a tick mismatch and throws if a
 * nested edit has no baseline.
 */
export function applyDelta(before: Snapshot, patch: Patch): Snapshot | null {
  return patch.from === before.tick ? merge(before, patch.fields) : null;
}
/** Compare successive private states for the same recipient. A null result means no message is needed. */
export function privateDelta(before: PrivateState, after: PrivateState): PrivatePatch | null {
  return diff(before, after) ?? null;
}
/**
 * Apply a trusted private patch to that player’s previous state without mutating it. Missing nested
 * baselines throw and require a fresh full state.
 */
export function applyPrivateDelta(before: PrivateState, patch: PrivatePatch): PrivateState {
  return merge(before, patch);
}
