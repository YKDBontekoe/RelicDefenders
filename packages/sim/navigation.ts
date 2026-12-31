import {
  floorAt,
  beneath,
  type Footprint,
  type Layout,
  type Point,
  type Solid,
  type Water,
} from '../content/layout';
import { elevation } from '../content/frontier/land';
import { clamp, distance2 } from './move';
import type { EnemyState } from './arena';

const tileWidth = 4;
interface Tile {
  floors: Solid[];
  air: Solid[];
  walls: Footprint[];
  water: Water[];
}

/**
 * Main lanes are authored, so an unobstructed walker needs no search. A small
 * shared flow field recovers pursuit units, displaced mobs and diverted lanes.
 * Destructible blockers are attack targets, never impenetrable navigation holes.
 */
export class Navigation {
  private size: number;
  private open: Uint8Array;
  private heights: Float32Array;
  private width: number;
  private tiles: Tile[];
  private links?: Uint8Array;
  private queue: Int16Array;
  private fields = new Map<number, Int16Array>();
  constructor(readonly scene: Layout) {
    // Frontier collision is sparse. Destructible obstacles feed each siege's local flow field.
    this.size = scene.land ? 1 : scene.bounds * 2 + 1;
    this.open = new Uint8Array(this.size ** 2);
    this.heights = new Float32Array(this.open.length);
    this.queue = new Int16Array(this.open.length);
    // The grid accelerates exact world-space queries. Height and edge tests
    // still use the authored planes, including fractional stair coordinates.
    this.width = Math.ceil(this.size / tileWidth);
    this.tiles = Array.from({ length: this.width ** 2 }, () => ({
      floors: [],
      air: [],
      walls: [],
      water: [],
    }));
    if (scene.land) return;
    for (const s of scene.solids) {
      this.cover(s, 3, (t) => t.air.push(s));
      if (s.approach) this.cover(s, 0, (t) => t.floors.push(s));
      // Reserve the entire shaft throughout travel, including at the low stop.
      else if (s.y < 1.6 && (s.h > 0.5 || s.kind === 'lift')) this.cover(s, 0.38, (t) => t.walls.push(s));
    }
    for (const gap of scene.cutouts) this.cover(gap, 0.38, (t) => t.walls.push(gap));
    for (const w of scene.water) this.cover(w, 0.25, (t) => t.water.push(w));
    for (let i = 0; i < this.open.length; i++) {
      const p = this.pos(i);
      this.heights[i] = this.height(p.x, p.z);
      this.open[i] = this.blocked(p.x, p.z) ? 0 : 1;
    }
  }
  private column(x: number) {
    return clamp(Math.floor((x + this.scene.bounds) / tileWidth), 0, this.width - 1);
  }
  private cover(s: Footprint, pad: number, add: (t: Tile) => void) {
    const dx = s.w * 0.5 + pad + 1e-6,
      dz = s.d * 0.5 + pad + 1e-6;
    const xMax = this.column(s.x + dx),
      zMax = this.column(s.z + dz);
    for (let z = this.column(s.z - dz); z <= zMax; z++)
      for (let x = this.column(s.x - dx); x <= xMax; x++) add(this.tiles[x + z * this.width]);
  }
  height(x: number, z: number) {
    if (this.scene.land) return elevation(this.scene.land.seed, x, z);
    const tile = this.tiles[this.column(x) + this.column(z) * this.width];
    let y = 0;
    for (const s of tile.floors) if (beneath(s, x, z)) y = Math.max(y, floorAt(s, x, z));
    return y;
  }
  /** Flyers climb over the full scene, including roofs above walkable lanes.
   * Start ascending three metres before an edge so they never pop onto it. */
  airFloor(x: number, z: number) {
    if (this.scene.land) {
      let y = this.height(x, z);
      for (const s of this.scene.spatial?.at(x, z) ?? [])
        if (beneath(s, x, z, 2)) y = Math.max(y, floorAt(s, x, z));
      return y;
    }
    const tile = this.tiles[this.column(x) + this.column(z) * this.width];
    let y = 0;
    for (const s of tile.air) {
      const gap = Math.max(0, Math.abs(x - s.x) - s.w / 2, Math.abs(z - s.z) - s.d / 2);
      if (gap < 3) y = Math.max(y, floorAt(s, x, z) * (1 - gap / 3));
    }
    return y;
  }
  blocked(x: number, z: number) {
    if (this.scene.land) {
      const y = this.height(x, z);
      for (const q of this.scene.spatial?.nearby({ x, z }, 0.38) ?? []) {
        if (q.y >= y + 1.65 || !beneath(q, x, z, 0.38)) continue;
        if (floorAt(q, x, z) > y + 0.5) return true;
      }
      return false;
    }
    const tile = this.tiles[this.column(x) + this.column(z) * this.width];
    for (const s of tile.walls) if (beneath(s, x, z, 0.38)) return true;
    for (const w of tile.water) if (beneath(w, x, z, 0.25) && this.height(x, z) < 0.23) return true;
    return false;
  }
  /** Reproject a ground spawn made by a flying unit or a distant spell.
   * Keep the exact position when clear, otherwise use the nearest open cell.
   * Matching elevations win over an inaccessible ledge directly below a flyer.
   */
  nearest(p: Point): Point {
    const b = this.scene.bounds;
    const x = clamp(p.x, -b, b),
      z = clamp(p.z, -b, b);
    if (!this.blocked(x, z)) return { x, y: this.height(x, z), z };
    if (this.scene.land) return this.sparseLanding({ x, y: this.height(x, z), z });
    return this.openPoint(p);
  }
  private sparseLanding(p: Point) {
    const limit = this.scene.bounds;
    for (let r = 1; r <= 16; r++) {
      for (let i = 0; i < 8 * r; i++) {
        const angle = (i * Math.PI) / (4 * r);
        const x = clamp(p.x + Math.sin(angle) * r, -limit, limit),
          z = clamp(p.z + Math.cos(angle) * r, -limit, limit);
        if (!this.blocked(x, z)) return { x, y: this.height(x, z), z };
      }
    }
    // With no open patch nearby, a ground summon can still fight its way out.
    return p;
  }
  private openPoint(p: Point) {
    const b = this.scene.bounds;
    const cx = clamp(Math.round(p.x), -b, b),
      cz = clamp(Math.round(p.z), -b, b);
    let best: Point | undefined,
      score = Infinity;
    for (let r = 0; r <= b * 2 && r - 0.5 < Math.sqrt(score); r++) {
      for (let dz = -r; dz <= r; dz++)
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
          const nx = cx + dx,
            nz = cz + dz;
          if (Math.abs(nx) > b || Math.abs(nz) > b) continue;
          const i = nx + b + (nz + b) * this.size;
          if (!this.open[i]) continue;
          const candidate = this.pos(i);
          const cost = distance2(candidate, p) + Math.abs(candidate.y - p.y) * 0.25;
          if (cost < score) {
            score = cost;
            best = candidate;
          }
        }
    }
    if (!best) throw Error('Arena has no passable ground');
    // The grid heights are Float32. Return the exact authored plane so
    // adjacent fractional landings agree with navigation and loot placement.
    best.y = this.height(best.x, best.z);
    return best;
  }
  canWalk(from: Point, x: number, z: number) {
    if (this.blocked(x, z)) return false;
    const vertical = Math.abs(this.height(x, z) - this.height(from.x, from.z));
    // A one-metre look-ahead must not shortcut the side of a staircase.
    return vertical <= 0.45 || vertical <= Math.hypot(x - from.x, z - from.z) * 0.74 + 0.03;
  }
  /** Sub-tick pursuit movement. Slide along a solid face when the diagonal
   * step clips a corner. Forced displacements still stop on contact. */
  walk(p: Point, x: number, z: number) {
    const direct = this.canWalk(p, x, z);
    if (direct) {
      p.x = x;
      p.z = z;
    } else if (x !== p.x && this.canWalk(p, x, p.z)) p.x = x;
    else if (z !== p.z && this.canWalk(p, p.x, z)) p.z = z;
    p.y = this.height(p.x, p.z);
    return direct;
  }
  displace(p: Point, x: number, z: number) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x - p.x, z - p.z) * 4));
    const dx = (x - p.x) / steps,
      dz = (z - p.z) / steps;
    for (let i = 0; i < steps; i++) {
      if (!this.canWalk(p, p.x + dx, p.z + dz)) break;
      p.x += dx;
      p.z += dz;
      p.y = this.height(p.x, p.z);
    }
  }
  /** Follow a bearing across open ground, stopping at obstacles and the field boundary. */
  push(p: Point, heading: number, metres: number) {
    const { x, z } = p;
    const limit = this.scene.bounds - 0.5;
    this.displace(
      p,
      clamp(x + metres * Math.sin(heading), -limit, limit),
      clamp(z + metres * Math.cos(heading), -limit, limit),
    );
    return x !== p.x || z !== p.z;
  }
  private index(p: Point) {
    const b = this.scene.bounds;
    return clamp(Math.round(p.x) + b, 0, b * 2) + clamp(Math.round(p.z) + b, 0, b * 2) * this.size;
  }
  private pos(i: number): Point {
    return {
      x: (i % this.size) - this.scene.bounds,
      z: Math.floor(i / this.size) - this.scene.bounds,
      y: this.heights[i],
    };
  }
  private walkingCell(p: Point) {
    const cell = this.index(p);
    // Rounding either coordinate can put a point on the wrong side of a
    // ledge. Follow the actual plane on the way to the grid, even where an
    // east-west slope meets a north-south stair.
    if (this.open[cell] && this.clearStep(p, this.pos(cell))) return cell;
    let best = cell,
      dist = Infinity;
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        const i = cell + dx + dz * this.size;
        if (!this.open[i]) continue;
        const next = this.pos(i),
          d = distance2(next, p);
        if (d < dist && d < 4 && this.clearStep(p, next)) {
          best = i;
          dist = d;
        }
      }
    return best;
  }
  /** A continuous incline can climb more in a metre than an enemy can
   * step up in one tick. Test the facets only at those steeper edges. */
  private linked(i: number, j: number) {
    if (!this.open[j]) return false;
    const rise = Math.abs(this.heights[i] - this.heights[j]);
    return rise <= 0.45 || (rise <= 0.78 && this.clearStep(this.pos(i), this.pos(j)));
  }
  /** One edge mask per walkable metre, shared by every pursuit field. */
  private connections() {
    const links = new Uint8Array(this.open.length),
      n = this.size;
    for (let i = 0; i < links.length; i++) {
      if (!this.open[i]) continue;
      if (this.linked(i, i + n)) {
        links[i] |= 1;
        links[i + n] |= 2;
      }
      if (i % n !== n - 1 && this.linked(i, i + 1)) {
        links[i] |= 4;
        links[i + 1] |= 8;
      }
    }
    return links;
  }
  private field(goal: number) {
    const cached = this.fields.get(goal);
    if (cached) return cached;
    let dist: Int16Array;
    if (this.fields.size >= 24) {
      const old = this.fields.keys().next().value!;
      dist = this.fields.get(old)!;
      this.fields.delete(old);
    } else dist = new Int16Array(this.open.length);
    dist.fill(32767);
    const queue = this.queue,
      links = (this.links ??= this.connections());
    let begin = 0,
      end = 1;
    // A hero may stand in shallows or on scenery. Flooding from a blocked
    // goal would tunnel straight through every wall connected to that tile.
    const source = this.open[goal] ? goal : this.index(this.openPoint(this.pos(goal)));
    queue[0] = source;
    dist[source] = 0;
    const n = this.size;
    while (begin < end) {
      const i = queue[begin++];
      const mask = links[i],
        d = dist[i] + 1;
      if (mask & 1 && dist[i + n] === 32767) {
        dist[i + n] = d;
        queue[end++] = i + n;
      }
      if (mask & 2 && dist[i - n] === 32767) {
        dist[i - n] = d;
        queue[end++] = i - n;
      }
      if (mask & 8 && dist[i - 1] === 32767) {
        dist[i - 1] = d;
        queue[end++] = i - 1;
      }
      if (mask & 4 && dist[i + 1] === 32767) {
        dist[i + 1] = d;
        queue[end++] = i + 1;
      }
    }
    this.fields.set(goal, dist);
    return dist;
  }
  private clearStep(from: Point, to: Point) {
    // Checking only the destination lets diagonal steering hug an impassable
    // corner forever. Use the same step height and substeps as displacements.
    const count = Math.ceil(Math.sqrt(distance2(from, to)) * 4);
    let prev = from;
    for (let i = 1; i <= count; i++) {
      const x = from.x + ((to.x - from.x) * i) / count,
        z = from.z + ((to.z - from.z) * i) / count;
      if (!this.canWalk(prev, x, z)) return false;
      prev = { x, y: 0, z };
    }
    return true;
  }
  steer(e: { view: Point & { flying?: boolean }; disengage: number }, dest: Point) {
    const v = e.view;
    if (v.flying || this.scene.land) return dest;
    // At a long detour (e.g. behind a raised aqueduct) the next metre
    // can be clear while the remainder of the direct line is still blocked.
    // Stay on the field until a fresh line all the way to the goal opens.
    if (e.disengage === 1) e.disengage = this.clearStep(v, dest) ? 0 : 36;
    if (!e.disengage) {
      const t = 1 / Math.max(1, Math.sqrt(distance2(v, dest)));
      if (this.canWalk(v, v.x + (dest.x - v.x) * t, v.z + (dest.z - v.z) * t)) return dest;
    }
    e.disengage = e.disengage > 0 ? e.disengage - 1 : 36;
    return this.followField(v, dest);
  }
  private followField(v: Point, dest: Point) {
    const current = this.walkingCell(v),
      goal = this.walkingCell(dest);
    const field = this.field(goal);
    const n = this.size;
    const links = this.links!;
    let best = current,
      score = field[current];
    for (const d of [n, -n, 1, -1, n + 1, n - 1, -n + 1, -n - 1]) {
      const j = current + d;
      if (!this.open[j] || field[j] >= score || Math.abs(this.heights[current] - this.heights[j]) > 0.78)
        continue;
      if (Math.abs(d) === 1) {
        if (!(links[current] & (d === 1 ? 4 : 8))) continue;
      } else if (Math.abs(d) === n) {
        if (!(links[current] & (d > 0 ? 1 : 2))) continue;
      } else {
        const dz = d > 0 ? n : -n;
        const dx = d - dz;
        const xLink = dx > 0 ? 4 : 8;
        const zLink = dz > 0 ? 1 : 2;
        // Both orthogonal paths around the corner must be open. Cutting
        // diagonally through a switchback strands slower units at its lip.
        if (
          !(links[current] & xLink) ||
          !(links[current + dz] & xLink) ||
          !(links[current] & zLink) ||
          !(links[current + dx] & zLink)
        )
          continue;
      }
      const next = this.pos(j);
      if (distance2(v, next) > 6.5 || !this.clearStep(v, next)) continue;
      best = j;
      score = field[j];
    }
    if (best !== current) return this.pos(best);
    // A blocked goal seeds the field from its nearest open cell. After
    // reaching that cell, close the fractional gap to the water's edge.
    if (field[current] === 0) return dest;
    // Step away from the adjacent cliff before rejoining the flow field.
    const center = this.pos(current);
    // A corner can be navigable only on the exact shared edge. A loose
    // arrival tolerance would alternate between the centre and the cliff.
    if (this.open[current] && distance2(v, center) > 0 && this.clearStep(v, center)) return center;
    return dest;
  }
}
/**
 * Resume at the end of the nearest horizontal lane segment. Ties prefer the later segment. With no
 * assigned lane, leave pursuit state unchanged.
 */
export function recoverLane(scene: Layout, e: EnemyState) {
  const lane = scene.lanes[e.view.lane];
  if (!lane) return;
  let best = Infinity,
    index = 1;
  for (let j = 1; j < lane.length; j++) {
    const a = lane[j - 1],
      b = lane[j];
    const dx = b.x - a.x,
      dz = b.z - a.z;
    const u = clamp(((e.view.x - a.x) * dx + (e.view.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const d = distance2(e.view, { x: a.x + dx * u, z: a.z + dz * u });
    if (d <= best) {
      best = d;
      index = j;
    }
  }
  e.waypoint = index;
  e.disengage = 0;
}
