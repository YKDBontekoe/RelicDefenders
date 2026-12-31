import { detour, obstructs } from '../../content/frontier/footpath';
import { marketLane } from '../../content/frontier/geography';
import { field, type Cell } from '../../content/frontier/land';
import { roadRules } from '../../content/frontier/roads';
import { onLand, signpost } from '../../content/frontier/trails';
import { beneath, type Solid } from '../../content/layout';
import type { Arena } from '../arena';

function obstacles(a: Arena, solids: Solid[]) {
  const walls: Solid[] = [];
  for (const q of solids) {
    const floor = a.nav.height(q.x, q.z);
    if (q.kind === 'ramp' || q.y >= floor + 1.77 || q.y + q.h <= floor + 0.48) continue;
    // detour sweeps a 38 cm soldier. A hero needs another 3 cm on either side.
    walls.push({ ...q, w: q.w + 0.06, d: q.d + 0.06 });
  }
  return walls;
}

/** Leave Greenvale's normal landing in place whenever a walker can reach the public road.
 * A castle can surround the sign without ever overlapping the protected arrival strip. */
export function crossroads(a: Arena): Cell {
  const { spawn } = field;
  const grid = a.scene.spatial;
  if (!grid) return spawn;
  const walls = obstacles(a, grid.unique(spawn, field.view));
  if (!walls.length) return spawn;
  const seed = a.config.seed;
  const { village } = signpost(seed, spawn);
  const lane = (offset: number) => onLand(seed, village, marketLane(village.biome, offset), offset);
  const start = onLand(seed, spawn, 0, 0);
  const approach = lane(roadRules.plaza);
  const floor = (x: number, z: number) => (a.nav.blocked(x, z) ? undefined : a.nav.height(x, z));
  if (detour(start, approach, walls, floor)) return spawn;

  // Start inside Hearthcross's building exclusion zone. Only use the uninterrupted
  // stretch of lane on its side of the walls, leaving space around a waiting traveler.
  let landing = approach;
  let prev = approach;
  for (let d = roadRules.plaza + 1; d < spawn.z - village.z; d++) {
    const at = lane(d);
    if (walls.some((q) => obstructs(prev, at, q)) || a.nav.blocked(at.x, at.z)) break;
    if (!grid.nearby(at, 2).some((q) => beneath(q, at.x, at.z, 2))) landing = at;
    prev = at;
  }
  return landing;
}
