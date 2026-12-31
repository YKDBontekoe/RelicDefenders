import type { Enemy, PrivateState, Snapshot } from '../sim/types';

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
  // Changed enemy rows. Each gap since the previous changed row and bitmask is
  // followed by the changed values in field order. Positions already on the
  // wire grid travel as small steps. A complemented gap marks full values.
  rows?: (number | boolean)[];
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

// Give the most frequently changing fields one-byte masks.
// A new Enemy field must be represented before it can enter the wire.
const enemyColumns = {
  x: 0,
  z: 1,
  y: 2,
  yaw: 3,
  hp: 4,
  hit: 5,
  tell: 6,
  shield: 7,
  part: 8,
  frozen: 9,
  hidden: 10,
  phase: 11,
  flying: 12,
  element: 13,
  kind: 14,
  elite: 15,
  lane: 16,
  boss: 17,
  maxHp: 18,
  maxPart: 19,
} as const satisfies Record<Exclude<keyof Enemy, 'id'>, number>;
/** x, z, y and yaw. Room frames place them on this grid, five millimetres apart. */
const placeColumns = 4;
const gridSteps = 200;
const onGrid = (value: number) => Math.round(value * gridSteps);
/** Adding zero turns negative zero into zero, which survives the trip. */
const snap = (value: number) => onGrid(value) / gridSteps + 0;
/** Move the enemies in a frame bound for players onto the wire grid. The rows are
 * the frame's own copies, so the simulation keeps its full precision. */
export function gridEnemies(frame: Snapshot) {
  for (const e of frame.enemies) {
    e.x = snap(e.x);
    e.y = snap(e.y);
    e.z = snap(e.z);
    e.yaw = snap(e.yaw);
  }
  return frame;
}
const placed = (e: Enemy) =>
  Object.is(e.x, snap(e.x)) &&
  Object.is(e.y, snap(e.y)) &&
  Object.is(e.z, snap(e.z)) &&
  Object.is(e.yaw, snap(e.yaw));
// Keep short steps in either direction to a single MessagePack byte.
const fold = (step: number) => (step < 0 ? -2 * step - 1 : 2 * step);
const unfold = (value: number) => (value % 2 ? -(value + 1) / 2 : value / 2);
const columns = (Object.keys(enemyColumns) as (keyof typeof enemyColumns)[]).sort(
  (a, b) => enemyColumns[a] - enemyColumns[b],
);

function enemyEdits(before: Enemy[], after: Enemy[]) {
  const reuse = indices(before, after);
  const edit: Edit = {};
  if (reuse) edit.reuse = reuse;
  else if (before.length !== after.length) edit.size = after.length;
  let last = -1;
  for (let i = 0; i < after.length; i++) {
    const old = before[reuse ? reuse[i] : i],
      current = after[i];
    if (old === current) continue;
    if (!old) {
      (edit.set ??= {})[i] = current;
      continue;
    }
    let mask = 0;
    for (let j = 0; j < columns.length; j++) {
      const field = columns[j];
      if (!Object.is(old[field], current[field])) mask |= 1 << j;
    }
    if (!mask) continue;
    const rows = (edit.rows ??= []);
    const gap = i - last - 1;
    last = i;
    const steps = placed(old) && placed(current);
    rows.push(steps ? gap : ~gap, mask);
    for (let j = 0; mask; mask >>>= 1, j++) {
      if (!(mask & 1)) continue;
      const value = current[columns[j]];
      rows.push(
        steps && j < placeColumns ? fold(onGrid(value as number) - onGrid(old[columns[j]] as number)) : value,
      );
    }
  }
  return edit.rows || edit.reuse || edit.set || edit.size !== undefined ? edit : undefined;
}

function applyRows(list: Enemy[], rows: (number | boolean)[]) {
  let index = -1;
  for (let pos = 0; pos < rows.length;) {
    const gap = rows[pos++],
      bits = rows[pos++];
    if (typeof gap !== 'number' || !Number.isInteger(gap)) throw Error('Invalid enemy patch');
    const steps = gap >= 0;
    index += 1 + (steps ? gap : ~gap);
    if (
      !list[index] ||
      typeof bits !== 'number' ||
      !Number.isInteger(bits) ||
      bits <= 0 ||
      bits >= 1 << columns.length
    )
      throw Error('Invalid enemy patch');
    const changed = { ...list[index] };
    for (let mask = bits, j = 0; mask; mask >>>= 1, j++) {
      if (!(mask & 1)) continue;
      const field = columns[j];
      let value = rows[pos++];
      if (steps && j < placeColumns) {
        if (typeof value !== 'number' || !Number.isInteger(value)) throw Error('Invalid enemy step');
        value = (onGrid(changed[field] as number) + unfold(value)) / gridSteps;
      }
      if (typeof value !== typeof changed[field]) throw Error('Invalid enemy field');
      (changed as Record<keyof Enemy, number | boolean>)[field] = value;
    }
    list[index] = changed;
  }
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
    if (edit.rows) applyRows(list as Enemy[], edit.rows);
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
  const { enemies: old, ...prior } = before;
  const { enemies: next, ...current } = after;
  const fields = diff(prior, current) ?? {};
  const changes = enemyEdits(old, next);
  if (changes) (fields.sub ??= {}).enemies = changes;
  return { from: before.tick, fields };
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
