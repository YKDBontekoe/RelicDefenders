import type { Point, Solid } from '../layout';

const span = (a: Point, b: Point) => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2);

/** Match the walker's radius with a swept interval. An approaching foot
 * soldier sees corners of tents and ramparts before entering a narrow pass. */
export function obstructs(a: Point, b: Point, q: Solid) {
  let enter = 0,
    exit = 1;
  for (const axis of ['x', 'z'] as const) {
    const delta = b[axis] - a[axis],
      offset = q[axis] - a[axis];
    const half = 0.38 + (axis === 'x' ? q.w : q.d) / 2;
    if (!delta) {
      if (Math.abs(offset) > half) return false;
      continue;
    }
    const lo = (offset - half) / delta,
      hi = (offset + half) / delta;
    enter = Math.max(enter, Math.min(lo, hi));
    exit = Math.min(exit, Math.max(lo, hi));
    if (exit < enter) return false;
  }
  return true;
}
function visible(a: Point, b: Point, walls: Solid[]) {
  return !walls.some((q) => obstructs(a, b, q));
}

/** Inverse stack of walkable corners. A visible goal needs no turns. No route means an enclosing wall. */
export function detour(
  from: Point,
  to: Point,
  walls: Solid[],
  floor: (x: number, z: number) => number | undefined,
) {
  if (visible(from, to, walls)) return [];
  const points = [from, to];
  for (const wall of walls) {
    if (points.length >= 98) break;
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) {
        const x = wall.x + dx * (wall.w / 2 + 0.577),
          z = wall.z + dz * (wall.d / 2 + 0.577);
        const y = floor(x, z);
        if (y != null) points.push({ x, y, z });
      }
  }
  return route(points, walls);
}
function route(points: Point[], walls: Solid[]) {
  const state = points.map((at, index) => ({
    at,
    index,
    dist: index ? Infinity : 0,
    done: false,
    prev: -1,
    remain: span(at, points[1]),
  }));
  for (;;) {
    let best = Infinity,
      at = -1;
    for (const p of state) {
      if (p.done || p.dist + p.remain >= best) continue;
      at = p.index;
      best = p.dist + p.remain;
    }
    if (at === -1) return;
    if (at === 1) break;
    const source = state[at];
    source.done = true;
    for (const p of state) {
      if (p.done) continue;
      const price = source.dist + span(source.at, p.at);
      if (price >= p.dist || !visible(source.at, p.at, walls)) continue;
      p.prev = at;
      p.dist = price;
    }
  }
  const path: Point[] = [];
  for (let i = state[1].prev; i > 0; i = state[i].prev) path.push(points[i]);
  return path;
}
