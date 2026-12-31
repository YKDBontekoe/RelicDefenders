import type { Holding, VisiblePart } from '../../../../packages/content/frontier/estate';
import { parts } from '../../../../packages/content/frontier/rules';
import { T, type M, type V } from '../core/sculpt';

import { type HingeTurn, hingeChange } from './castleHinges';

const side = 16;
export interface RenderPart {
  item: VisiblePart;
  root: M;
  center: V;
  size: number;
  hinge?: HingeTurn;
  covered?: boolean;
}
interface Section {
  center: V;
  items: Map<number, RenderPart>;
}
interface Claim {
  x: number;
  y: number;
  z: number;
  parts?: VisiblePart[];
  byId: Map<number, Section>;
  sections: Map<number, Section>;
  courses: Map<string, RenderPart>;
}

function finishedWall(p: VisiblePart) {
  return (p.kind === 'wall' || p.kind === 'reinforced') && !p.unfinished && p.hp > 0;
}

// Courses on either side of a section boundary share this index. Snap only the
// lookup key to millimetres so that adding the wall height survives float rounding.
function course(p: VisiblePart, step = 0) {
  const y = Math.round((p.y + step * parts.wall.h) * 1000);
  const axis = Math.round((2 * p.yaw) / Math.PI) & 1;
  return [Math.round(p.x * 1000), y, Math.round(p.z * 1000), axis].join('/');
}
function setCourse(c: Claim, entry: RenderPart, present: boolean) {
  const p = entry.item;
  if (!finishedWall(p)) return;
  const anchor = course(p);
  if (present) {
    c.courses.set(anchor, entry);
    entry.covered = c.courses.has(course(p, 1));
  } else {
    if (c.courses.get(anchor) !== entry) return;
    c.courses.delete(anchor);
  }
  const below = c.courses.get(course(p, -1));
  if (below) below.covered = present;
}

function piece(claim: Claim, p: VisiblePart, now: number, prior?: RenderPart): RenderPart {
  const { w, d, h } = p.kind === 'defense' ? { w: 2.1, d: 2.1, h: 2.1 } : parts[p.kind];
  const x = claim.x + p.x,
    y = claim.y + p.y,
    z = claim.z + p.z;
  const hinge =
    p.kind === 'gatehouse' || p.kind === 'drawbridge' ? hingeChange(prior?.hinge, !!p.open, now) : undefined;
  if (p.kind === 'drawbridge') {
    return {
      item: p,
      root: T(x, y, z, p.yaw),
      center: [x, y + d / 2, z],
      size: Math.hypot(w, d, d) * 0.54,
      hinge,
    };
  }
  const center: V = [x, y + h / 2, z];
  return { item: p, root: T(x, y, z, p.yaw), center, hinge, size: Math.hypot(w, d, h) * 0.54 };
}

function assign(c: Claim, p: VisiblePart, now: number) {
  const x = Math.floor(p.x / side),
    y = Math.floor(p.y / side),
    z = Math.floor(p.z / side);
  const key = x * 1024 + y * 32 + z;
  let next = c.sections.get(key);
  if (!next) {
    const center: V = [c.x + (x + 0.5) * side, c.y + (y + 0.5) * side, c.z + (z + 0.5) * side];
    next = { center, items: new Map() };
    c.sections.set(key, next);
  }
  const old = c.byId.get(p.id);
  const prior = old?.items.get(p.id);
  if (prior) {
    const q = prior.item;
    if (
      q.kind === p.kind &&
      finishedWall(q) &&
      finishedWall(p) &&
      q.x === p.x &&
      q.y === p.y &&
      q.z === p.z &&
      q.yaw === p.yaw
    ) {
      prior.item = p;
      return;
    }
    setCourse(c, prior, false);
  }
  const entry = piece(c, p, now, prior);
  setCourse(c, entry, true);
  if (old && old !== next) old.items.delete(p.id);
  next.items.set(p.id, entry);
  c.byId.set(p.id, next);
}

/** Per-scene static batches. Health deltas keep every unaffected transform and section.
 * A move, a destruction or leaving the area retires just the corresponding entries. */
export class CastleSections {
  private claims = new Map<string, Claim>();
  retain(visible: Holding[]) {
    for (const id of this.claims.keys())
      if (!visible.some((c) => c.id === id && !c.ruinsUntil)) this.claims.delete(id);
  }
  sections(claim: Holding, now = 0) {
    const { x, y, z, parts, id } = claim;
    let c = this.claims.get(id);
    if (!c || x !== c.x || y !== c.y || z !== c.z) {
      c = { x, y, z, sections: new Map(), byId: new Map(), courses: new Map() };
      this.claims.set(id, c);
    }
    if (c.parts === parts) return c.sections.values();
    c.parts = parts;
    const keep = new Set<number>();
    for (const p of parts) {
      if (p.kind === 'defense' && !p.unfinished && !p.worker) continue;
      keep.add(p.id);
      if (c.byId.get(p.id)?.items.get(p.id)?.item !== p) assign(c, p, now);
    }
    if (keep.size !== c.byId.size)
      for (const [id, section] of c.byId)
        if (!keep.has(id)) {
          setCourse(c, section.items.get(id)!, false);
          section.items.delete(id);
          c.byId.delete(id);
        }
    for (const [key, section] of c.sections) if (!section.items.size) c.sections.delete(key);
    return c.sections.values();
  }
}
