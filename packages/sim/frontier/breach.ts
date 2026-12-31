import { type Point, type Solid } from '../../content/layout';
import { cores, castleRules } from '../../content/frontier/rules';
import { type Castle, type Component } from '../../content/frontier/estate';
import { elevation } from '../../content/frontier/land';
import { envelope } from '../../content/frontier/placement';
import { partSolids } from '../../content/frontier/solids';
import { FieldGrid } from '../../content/frontier/grid';
import { EnemyId, enemyById, DefenseId } from '../../content';
import { siegeRules } from '../../content/frontier/siege';
import { type Arena, type EnemyState, type Member, type Structure, at, within } from '../arena';
import { clamp, distance2, dist2 } from '../move';
import { obstructs } from '../../content/frontier/footpath';

type Surface = Solid & { part: Component };
const size = 1.25;
const margin = castleRules.approach + 3;
const heavy = (e: EnemyState) =>
  e.view.kind === EnemyId.Brute || e.view.kind === EnemyId.Golem || e.view.kind === EnemyId.SiegeBeast;
const offsets = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];
const ground = (q: Solid, y: number) => q.y < y + 1.65 && q.y + q.h > y + 0.5;
type Order = { at: Point; attack?: string | number };

/** A shared reverse cost field. Unbroken ramparts cost time, never infinite distance.
 * A cheap detour through an open gate wins over a long siege at an intact bastion. */
class Flow {
  readonly span: number;
  readonly width: number;
  readonly distance: Float32Array;
  readonly terrain: Float32Array;
  readonly cost: Uint16Array;
  private readonly cover = new Map<number, { part: number; penalty: number }[]>();
  private readonly ring: Int32Array;
  private readonly queued: Uint8Array;
  constructor(
    private readonly core: Castle,
    seed: number,
  ) {
    this.span = Math.ceil((cores[core.level - 1].radius + margin) / size);
    this.width = 2 * this.span + 1;
    const count = this.width ** 2;
    this.distance = new Float32Array(count);
    this.terrain = new Float32Array(count);
    this.cost = new Uint16Array(count);
    this.ring = new Int32Array(count + 1);
    this.queued = new Uint8Array(count);
    for (let i = 0; i < count; i++) this.terrain[i] = elevation(seed, this.x(i), this.z(i));
  }
  private x(i: number) {
    return ((i % this.width) - this.span) * size + this.core.x;
  }
  private z(i: number) {
    return (Math.floor(i / this.width) - this.span) * size + this.core.z;
  }
  private index(x: number, z: number) {
    const u = clamp(Math.round((x - this.core.x) / size) + this.span, 0, this.width - 1);
    const v = clamp(Math.round((z - this.core.z) / size) + this.span, 0, this.width - 1);
    return u + v * this.width;
  }
  reset() {
    this.cost.fill(0);
    this.cover.clear();
  }
  private cells(q: Surface, visit: (i: number) => void) {
    const lower = this.index(q.x - q.w / 2, q.z - q.d / 2),
      upper = this.index(q.x + q.w / 2, q.z + q.d / 2);
    const length = (upper % this.width) - (lower % this.width);
    for (let j = lower; j <= upper; j += this.width)
      for (let i = j; i <= j + length; i++) if (ground(q, this.terrain[i])) visit(i);
  }
  paint(q: Surface) {
    const p = q.part;
    if (p.open && p.kind === 'door') return;
    const weight = p.unfinished ? 4 : p.kind === 'gate' || p.kind === 'gatehouse' ? 8 : p.defense ? 10 : 17;
    const penalty = Math.ceil((weight * p.hp) / p.maxHp);
    this.cells(q, (i) => {
      this.cost[i] = Math.max(this.cost[i], penalty);
      const stack = this.cover.get(i);
      const entry = { part: p.id, penalty };
      if (stack) stack.push(entry);
      else this.cover.set(i, [entry]);
    });
  }
  /** Losing a wall can only lower travel cost. Relax just the changed front and its cheaper
   * descendants. Overlapping floors, gates and pillars retain their own penalties. */
  remove(lost: Surface[], ids: ReadonlySet<number>) {
    const affected = new Set<number>();
    for (const q of lost) this.cells(q, (i) => affected.add(i));
    const seeds = new Set<number>();
    for (const i of affected) {
      const stack = this.cover.get(i);
      if (!stack) continue;
      const keep = stack.filter((v) => !ids.has(v.part));
      if (keep.length) this.cover.set(i, keep);
      else this.cover.delete(i);
      const next = keep.reduce((n, v) => Math.max(n, v.penalty), 0);
      if (next >= this.cost[i]) continue;
      this.cost[i] = next;
      for (const j of [i - 1, i + 1, i + this.width, i - this.width])
        if (j >= 0 && j < this.distance.length) seeds.add(j);
    }
    if (seeds.size) this.solve(seeds);
  }
  solve(seeds?: Set<number>) {
    const { width: w, ring, queued, terrain, cost, distance: d } = this;
    let head = 0,
      tail = 0;
    if (!seeds) {
      const source = this.index(this.core.x, this.core.z);
      d.fill(Infinity);
      d[source] = 0;
      seeds = new Set([source]);
    }
    for (const seed of seeds) {
      ring[tail++] = seed;
      queued[seed] = 1;
    }
    while (head !== tail) {
      const n = ring[head++];
      if (head === ring.length) head = 0;
      queued[n] = 0;
      const x = n % w;
      for (let k = 0; k < 4; k++) {
        if ((k === 0 && !x) || (k === 2 && x === w - 1)) continue;
        const i = n + (k === 0 ? -1 : k === 1 ? w : k === 2 ? 1 : -w);
        if (i < 0 || i >= d.length) continue;
        const next = d[n] + 1 + cost[i] + Math.round(2 * Math.abs(terrain[n] - terrain[i]));
        if (next >= d[i]) continue;
        d[i] = next;
        if (queued[i]) continue;
        queued[i] = 1;
        ring[tail++] = i;
        if (tail === ring.length) tail = 0;
      }
    }
  }
  /** Do not pull a whole rank into the same row of cells on empty land.
   * Keep the direct bearing only while a clear corridor descends the cost field. */
  private openGround(p: Point, base: number) {
    const x = this.core.x - p.x,
      z = this.core.z - p.z;
    const d = Math.hypot(x, z);
    if (d < size * 6) return;
    const dx = (x * size) / d,
      dz = (z * size) / d;
    let end = base;
    for (let n = 0; n <= 5; n++) {
      end = this.index(p.x + dx * n, p.z + dz * n);
      if (
        this.cost[end] ||
        this.cost[end - 1] ||
        this.cost[end + 1] ||
        this.cost[end - this.width] ||
        this.cost[end + this.width]
      )
        return;
    }
    if (this.distance[end] + 2 > this.distance[base]) return;
    return { x: p.x + 2 * dx, z: p.z + 2 * dz, y: this.terrain[this.index(p.x + 2 * dx, p.z + 2 * dz)] };
  }
  seek(p: Point) {
    const base = this.index(p.x, p.z);
    const open = this.openGround(p, base);
    if (open) return open;
    let best = base,
      score = Infinity;
    for (const [dx, dz] of offsets) {
      const i = base + dx + dz * this.width;
      if (i < 0 || i >= this.distance.length || Math.abs((i % this.width) - (base % this.width)) > 1)
        continue;
      // A diagonal shortcut past a solid corner can intersect the jamb even
      // when the destination cell is free. Reach the opening along one axis first.
      if (dx && dz && (this.cost[base + dx] || this.cost[base + dz * this.width])) continue;
      const dist = this.distance[i];
      const move = dist + (Math.hypot(this.x(i) - p.x, this.z(i) - p.z) / size) * 0.68;
      if (move < score) {
        score = move;
        best = i;
      }
    }
    return { x: this.x(best), z: this.z(best), y: this.terrain[best] };
  }
}

/** Find the contact point on a component, including long walls and elevated platforms. */
export function impactPoint(q: Solid, p: Point) {
  return {
    x: clamp(p.x, q.x - q.w / 2, q.x + q.w / 2),
    z: clamp(p.z, q.z - q.d / 2, q.z + q.d / 2),
    y: clamp(p.y, q.y, q.y + q.h),
  };
}
/** A lateral correction leaves forward motion intact. A pair with coincident
 * centres splits by spawn order, even when the pair straddles a spatial bin. */
function impulse(e: EnemyState, goal: Point, grid: FieldGrid<EnemyState>) {
  const p = e.view;
  const dx = goal.x - p.x,
    dz = goal.z - p.z;
  const length = Math.hypot(dx, dz);
  if (length < 0.1) return goal;
  const rightX = dz / length,
    rightZ = -dx / length;
  let side = 0;
  let neighbours = 0;
  for (const other of grid.nearby(p, 1.9)) {
    const q = other.view;
    if (q === p || q.hp <= 0 || q.flying !== p.flying) continue;
    const d = distance2(p, q);
    const gap = heavy(e) || heavy(other) || p.boss >= 0 || q.boss >= 0 ? 1.87 : 1.29;
    if (d >= gap * gap) continue;
    const offset = (p.x - q.x) * rightX + (p.z - q.z) * rightZ;
    const dir = Math.abs(offset) > 0.01 ? Math.sign(offset) : e.serial < other.serial ? -1 : 1;
    side += dir * (1 - Math.sqrt(d) / gap);
    if (++neighbours >= 12) break;
  }
  if (!side) return goal;
  const bias = Math.min(2.5, length) * clamp(side, -0.82, 0.82);
  return { x: goal.x + rightX * bias, z: goal.z + rightZ * bias, y: goal.y };
}

// Artillery, heavy troops and fliers freely attack a flank. Ground shooters
// press through a gap until a battery or production site comes within range.
function attacksFlank(part: Component, free: boolean, ranged: boolean) {
  return free || !!part.defense || (ranged && part.producedAt != null);
}

/** Surface samples handle long walls, open gate piers and elevated mounts independently.
 * One target decision covers several motion steps. The hull and action remain authoritative. */
export class Breach {
  readonly surfaces: Surface[] = [];
  readonly sites = new FieldGrid<Surface>(6);
  readonly foes = new FieldGrid<EnemyState>(6);
  readonly guns = new FieldGrid<Structure>(10);
  private standards: Structure[] = [];
  private orders = new WeakMap<EnemyState, { due: number; order: Order }>();
  private flow: Flow;
  private level: number;
  constructor(
    private readonly a: Arena,
    private core: Castle,
  ) {
    this.level = core.level;
    this.flow = new Flow(core, a.config.seed);
    this.rebuild(core);
  }
  rebuild(c: Castle) {
    if (this.level !== c.level || this.core.x !== c.x || this.core.z !== c.z)
      this.flow = new Flow(c, this.a.config.seed);
    this.level = c.level;
    this.core = c;
    this.flow.reset();
    this.orders = new WeakMap();
    this.surfaces.length = 0;
    this.sites.clear();
    for (const part of c.parts)
      if (part.hp > 0) {
        const solids = part.defense || part.unfinished ? [envelope(c, part)] : partSolids(c, part);
        for (const q of solids) {
          const surface = { ...q, part };
          this.surfaces.push(surface);
          this.sites.insert(surface, q, q.w / 2, q.d / 2);
          this.flow.paint(surface);
        }
      }
    this.flow.solve();
    this.guns.clear();
    this.standards = [];
    for (const t of this.a.structures) {
      this.guns.insert(t, t.view);
      if (t.view.kind === DefenseId.RallyStandard) this.standards.push(t);
    }
  }
  remove(ids: ReadonlySet<number>, towers: ReadonlyMap<number, Structure>) {
    const lost: Surface[] = [];
    let end = 0;
    for (const q of this.surfaces) {
      if (!ids.has(q.part.id)) {
        this.surfaces[end++] = q;
        continue;
      }
      this.sites.remove(q, q, q.w / 2, q.d / 2);
      lost.push(q);
    }
    this.surfaces.length = end;
    this.flow.remove(lost, ids);
    for (const id of ids) {
      const t = towers.get(id);
      if (t) this.guns.remove(t, t.view);
    }
    this.standards = this.standards.filter((t) => !ids.has(t.view.component!));
  }
  index() {
    this.foes.clear();
    for (const e of this.a.foes) if (e.view.hp > 0) this.foes.insert(e, e.view);
  }
  allies(p: Point, reach: number) {
    return reach === Infinity ? this.standards : this.guns.nearby(p, reach);
  }
  private pick(e: EnemyState, hero?: Member): Order {
    const v = e.view,
      r = e.reach;
    const go = (p: Point, id: string | number): Order =>
      within(v, p, r + 0.3) ? { at: p, attack: id } : { at: p };
    if (e.lure && e.taunt > 0) {
      const lure = e.lure.view;
      if (('hp' in lure ? lure.hp > 0 : lure.state === 'alive') && within(lure, v, 12))
        return go(lure, lure.id);
    }
    const hunts = enemyById[v.kind]?.huntsHeroes;
    if (
      hero &&
      within(hero.view, this.core, cores[this.core.level - 1].radius + 8) &&
      (hunts || within(v, hero.view, Math.min(r + 0.3, 4))) &&
      (v.flying || r > 4 || Math.abs(v.y - hero.view.y) < 2.5) &&
      this.a.physics.clear(at(v, 1), at(hero.view, 1))
    )
      return go(hero.view, hero.view.id);
    const step = v.flying ? this.core : this.flow.seek(v);
    const first = this.chooseStructure(e, step);
    if (first) return first;
    if (within(v, this.core, r + 0.85)) return { at: at(this.core), attack: 'core' };
    return { at: impulse(e, step, this.foes) };
  }
  private chooseStructure(e: EnemyState, step: Point) {
    const p = e.view,
      reach = e.reach;
    const siege = heavy(e),
      sniper = reach > 4 || p.flying;
    const free = siege || p.flying;
    const scan = p.flying ? Math.max(11, reach + 0.5) : reach + 0.42;
    let score = Infinity,
      best: Order | undefined;
    for (const q of this.sites.unique(p, scan)) {
      const part = q.part;
      if (part.hp <= 0) continue;
      if (!attacksFlank(part, free, sniper) && !obstructs(p, step, q)) continue;
      const valuable = !!part.defense || part.producedAt != null;
      const target = impactPoint(q, p);
      const d = p.flying ? distance2(p, target) : dist2(p, target);
      if (d > scan * scan || (!sniper && !ground(q, p.y))) continue;
      const gate = part.kind === 'gate' || part.kind === 'gatehouse';
      const inRange = d <= (reach + 0.34) ** 2;
      if (!inRange && (!p.flying || !valuable)) continue;
      const weight =
        d +
        (part.hp / part.maxHp) * 3 +
        (inRange ? 0 : 100) -
        ((valuable && sniper) || (siege && gate) ? 6 : 0);
      if (weight >= score) continue;
      score = weight;
      best = inRange ? { at: target, attack: 'core' } : { at: target };
    }
    return best;
  }
  target(e: EnemyState, hero?: Member) {
    const old = this.orders.get(e);
    if (old && old.due > this.a.tick && !e.taunt) return old.order;
    const order = this.pick(e, hero);
    this.orders.set(e, { due: this.a.tick + siegeRules.liveTargetTicks + (e.serial % 3), order });
    return order;
  }
}
