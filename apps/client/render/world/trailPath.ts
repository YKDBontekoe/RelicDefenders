import type { Point, Layout, Solid } from '../../../../packages/content/layout';
import { beneath } from '../../../../packages/content/layout';
import { elevation, type Site } from '../../../../packages/content/frontier/land';
import { marketLane } from '../../../../packages/content/frontier/geography';
import { detour } from '../../../../packages/content/frontier/footpath';
import type { Holding } from '../../../../packages/content/frontier/estate';
import { cores, parts } from '../../../../packages/content/frontier/rules';
import { envelope, metres } from '../../../../packages/content/frontier/placement';
import { onLand } from '../../../../packages/content/frontier/trails';

/** Aim along the lane for an arrival from the crossroads. A shortcut across the village
 * still works when the rider has left the road or is approaching from the other side. */
function arrivals(seed: number, from: Point, to: Point, town?: Site) {
  const way: Point[] = [];
  if (town) {
    const offset = from.z - town.z;
    const lane = (z: number) => marketLane(town.biome, z);
    if (offset > 2 && offset < 177 && Math.abs(from.x - town.x - lane(offset)) < 13) {
      for (let z = offset - 6; z > 1 && way.length < 5; z -= 6) way.push(onLand(seed, town, lane(z), z));
      if (way.length >= 5) return way;
      way.push(onLand(seed, town, lane(-2), -2));
      if (to.z < town.z - 3) way.push(onLand(seed, town, to.x - town.x, -2));
    }
  }
  way.push(to);
  return way;
}

/** With no walkable route, an owner can still operate a nearby door. Approach
 * the reachable face of the actual leaf or raised deck and wait for it to open. */
function reachableLatch(
  home: Holding,
  from: Point,
  to: Point,
  walls: Solid[],
  floor: Parameters<typeof detour>[3],
) {
  const options: { at: Point; distance: number }[] = [];
  for (const p of home.parts) {
    if (p.unfinished || p.hp <= 0) continue;
    if (p.kind === 'drawbridge' ? !p.open : p.open || !['door', 'gate', 'gatehouse'].includes(p.kind))
      continue;
    const leaf = envelope(home, p);
    if (metres(from, leaf) > 31) continue;
    // On the road side of a raised deck the usable spot is beyond its free end.
    const outside = p.kind === 'drawbridge' ? parts.drawbridge.d + 0.74 : 1.1;
    for (const d of [-1.1, outside]) {
      const x = leaf.x + Math.sin(p.yaw) * d,
        z = leaf.z + Math.cos(p.yaw) * d;
      const y = floor(x, z);
      if (y == null || Math.abs(leaf.y - y) > 1.4) continue;
      const at = { x, y, z };
      if (metres(at, home) <= cores[home.level - 1].radius)
        options.push({ at, distance: metres(from, at) + metres(leaf, to) });
    }
  }
  options.sort((a, b) => a.distance - b.distance);
  for (const { at } of options.slice(0, 8)) {
    const turns = detour(from, at, walls, floor);
    if (turns) return { at, turns };
  }
}

/** Trace the first twenty metres through the public collision layout. Stop at a sealed gate. */
export function litRoute(scene: Layout, seed: number, from: Point, to: Point, town?: Site, home?: Holding) {
  const floor = (x: number, z: number) => elevation(seed, x, z);
  const walls = (scene.spatial?.unique(from, 33) ?? []).filter((q) => {
    if (q.kind === 'ramp' || beneath(q, from.x, from.z, 0.38)) return false;
    const y = floor(q.x, q.z);
    return q.y < y + 1.6 && q.y + q.h > y + 0.45;
  });
  const point = (x: number, z: number) =>
    walls.some((q) => beneath(q, x, z, 0.4)) ? undefined : floor(x, z);
  const points: { at: Point; dist: number; exit?: true }[] = [{ at: from, dist: 0 }];
  let prev = from,
    dist = 0;
  for (const stop of arrivals(seed, from, to, town)) {
    const turns = detour(prev, stop, walls, point);
    const route = turns ? { at: stop, turns } : home && reachableLatch(home, prev, stop, walls, point);
    if (!route) break;
    for (const next of [...route.turns.reverse(), route.at]) {
      const span = metres(prev, next);
      if (span < 0.0001) continue;
      dist += span;
      points.push({ at: next, dist });
      if (dist >= 22) return points;
      prev = next;
    }
    if (!turns) {
      points.at(-1)!.exit = true;
      break;
    }
  }
  return points;
}

export function alongRoute(points: ReturnType<typeof litRoute>, distance: number) {
  for (let i = 1; i < points.length; i++) {
    const b = points[i],
      a = points[i - 1];
    if (distance > b.dist) continue;
    const fraction = (distance - a.dist) / (b.dist - a.dist);
    return { x: a.at.x + (b.at.x - a.at.x) * fraction, z: a.at.z + (b.at.z - a.at.z) * fraction };
  }
  return points.at(-1)!.at;
}
