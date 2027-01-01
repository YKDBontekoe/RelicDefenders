import { weapons } from '../../../../packages/content';
import { RegionId } from '../../../../packages/content/ids';
import { type Layout, type Point, groundAt, waterAt } from '../../../../packages/content/layout';
import type { Effect, Snapshot } from '../../../../packages/sim/types';
import { nearby } from '../core/footing';
import { PI, TAU, atan2, clamp, cos, hypot, max, min, random, sin } from '../core/sculpt';
import { clearOfDevices } from './landscape';
import { type Spot, WildGround, soften } from './wildGround';

export type Species = 'deer' | 'hare' | 'fox' | 'bird';
interface Animals {
  species: Species;
  count: number;
  /** Coat or plumage, and the contrasting tip of an ear or wing. */
  coat: number;
  tip: number;
}
const birds = (coat: number, tip: number, count = 6): Animals => ({ species: 'bird', count, coat, tip });
const deer = (coat: number, tip: number): Animals => ({ species: 'deer', count: 3, coat, tip });
const hares = (coat: number, tip: number): Animals => ({ species: 'hare', count: 2, coat, tip });
const foxes = (coat: number, tip: number): Animals => ({ species: 'fox', count: 2, coat, tip });
const raven = [0x3a3348, 0x6a5068] as const;
/** In order of importance. Reduced effects keeps the first of every kind. */
const residents: Record<number, Animals[]> = {
  [RegionId.EmberfallKeep]: [
    birds(0xf4e6cb, 0x6b4a3b),
    deer(0xb9773f, 0xfdeccb),
    birds(0xc9835a, 0x5b3a35),
    hares(0xb78d62, 0x2d2332),
    birds(0xf4e6cb, 0x6b4a3b, 5),
  ],
  [RegionId.VerdantRuins]: [
    birds(0xffe07a, 0x3c7a62),
    deer(0xa9683a, 0xfff0c8),
    birds(0x7fd0c0, 0x2f5a6e),
    foxes(0xe56427, 0xfdefcc),
    birds(0xffe07a, 0x3c7a62, 5),
  ],
  [RegionId.BrasswaterMill]: [
    birds(0xe7eef2, 0x3f5064),
    hares(0x9b7a58, 0x2d2332),
    birds(0xb98a5d, 0x41506b),
    foxes(0xc9622f, 0xfdefcc),
  ],
  [RegionId.LanternQuarry]: [
    birds(...raven),
    foxes(0x9c6b7c, 0xf3d9d0),
    birds(...raven, 5),
    hares(0xa78c9d, 0x3a2b3c),
  ],
  [RegionId.FrostveilPass]: [
    birds(0xf7fbff, 0x7f9dbd),
    deer(0xc9d3dd, 0xffffff),
    birds(0xf7fbff, 0x7f9dbd),
    hares(0xe4eff7, 0x46546d),
    foxes(0xe9f1f7, 0xffffff),
  ],
  [RegionId.AshenFoundry]: [birds(...raven, 7), foxes(0x5a3a44, 0xd98a5a), birds(...raven)],
  [RegionId.GalehookIsles]: [
    birds(0xfaf3e4, 0x303955, 7),
    hares(0xbc9a68, 0x2d2332),
    birds(0xfaf3e4, 0x303955),
  ],
  [RegionId.HollowObservatory]: [
    birds(0xc4c9f4, 0x555aa6),
    deer(0x8f97c6, 0xe6e9ff),
    birds(0xc4c9f4, 0x555aa6, 5),
    foxes(0x7d82b8, 0xe6e9ff),
  ],
  [RegionId.CrownOfChains]: [
    birds(...raven, 7),
    hares(0x8a7568, 0x2d2332),
    birds(...raven),
    foxes(0xa5523a, 0xf1d3bd),
  ],
  [RegionId.RiftNexus]: [
    birds(0xd9b2ff, 0x6a46b4),
    deer(0xa184d6, 0xf3dcff),
    birds(0xd9b2ff, 0x6a46b4),
    foxes(0x8d63c4, 0xf3dcff),
  ],
};

/** Metres at which a hero on foot is too close. */
const shyness: Record<Species, number> = { deer: 7.5, hare: 4.5, fox: 6, bird: 4.5 };
const paces: Record<Species, number> = { deer: 9.6, hare: 8, fox: 8.8, bird: 8.4 };
const strolls: Record<Species, number> = { deer: 0.85, hare: 1.5, fox: 1.1, bird: 0.7 };
/** Metres between neighbours. */
const spacing: Record<Species, number> = { deer: 2.1, hare: 1.5, fox: 1.7, bird: 1.1 };
const loud = new Set<Effect['kind']>(['explosion', 'strike', 'beam', 'bolt', 'shock', 'freeze', 'burn']);
const gunshot = 30,
  swordplay = 11,
  blast = 14;
/** Seconds of peace before anything comes back. */
const settle = 4;
const flight = 5;

export interface Animal {
  species: Species;
  size: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Metres covered on foot, which drives the legs. */
  stride: number;
  speed: number;
  /** How far the head is up, 0 to 1. */
  alert: number;
  /** 1 on the wing, 0 on its feet. */
  airborne: number;
  /** Metres a second upwards on the way out. */
  climb: number;
  /** 0 is gone. */
  visible: number;
  age: number;
  coat: number;
  tip: number;
  /** A stag wears antlers. */
  stag: boolean;
}
interface Member extends Animal {
  home: Spot;
  goal: Spot;
  path: Spot[];
  delay: number;
  rest: number;
  heading: number;
  from: Point;
}
type Mood = 'calm' | 'startled' | 'away' | 'returning';
interface Group {
  animals: Animals;
  mood: Mood;
  members: Member[];
  /** Seconds of quiet still needed, and the time since the last scare. */
  clock: number;
  home?: Spot;
  rng: () => number;
}

const turn = (from: number, to: number) => atan2(sin(to - from), cos(to - from));
function toLane(scene: Layout, x: number, z: number) {
  let best = Infinity;
  for (const lane of scene.lanes)
    for (let i = 1; i < lane.length; i++) {
      const a = lane[i - 1],
        b = lane[i];
      const dx = b.x - a.x,
        dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1));
      best = min(best, hypot(a.x + dx * t - x, a.z + dz * t - z));
    }
  return best;
}

/** Animals that live on a battlefield between the waves. They read the snapshot and never change it:
 * nothing can hit, block or target them. Every client runs its own copy from the mission seed. */
export class Herds {
  private place = '';
  private scene?: Layout;
  private ground?: WildGround;
  private groups: Group[] = [];
  private tick = 0;
  private lastEffect = -1;
  private takeoffs: Point[] = [];

  get animals(): readonly (readonly Animal[])[] {
    return this.groups.map((g) => (g.mood === 'away' && !g.members.some((m) => m.visible) ? [] : g.members));
  }
  /** Places where a flock has just burst into the air. Each is reported once. */
  flushed(): Point[] {
    return this.takeoffs.splice(0);
  }
  update(snap: Snapshot, scene: Layout, dt: number, still = false) {
    const place = snap.config.runId + '/' + snap.map;
    const arrived = place !== this.place;
    if (arrived) this.settleIn(snap, place);
    if (this.scene !== scene) {
      this.scene = scene;
      this.ground = this.groups.length ? new WildGround(scene) : undefined;
    }
    if (!this.groups.length) return;
    const quiet = snap.phase === 'prep' || snap.phase === 'postmatch' || snap.phase === 'victory';
    const noises = this.listen(snap, arrived);
    if (snap.paused) return;
    for (const [i, g] of this.groups.entries()) {
      if (g.mood === 'calm' || g.mood === 'returning') {
        const threat = quiet ? this.danger(snap, g, noises) : this.nearestGate(g);
        if (threat) this.startle(g, threat, !quiet, still);
      } else if (g.mood === 'away') {
        if (!quiet || noises.some((n) => n.reach >= gunshot)) g.clock = max(g.clock, settle + i * 1.3);
        else g.clock -= dt;
        if (quiet && g.clock <= 0) this.invite(snap, g, i, arrived, still);
      }
      this.advance(g, dt, still);
    }
  }
  /** One search a frame after the arrival. A group that finds no room tries again a second later. */
  private invite(snap: Snapshot, g: Group, index: number, arrived: boolean, still: boolean) {
    for (let tries = arrived ? 5 : 1; tries > 0; tries--)
      if (this.welcome(snap, g, index, arrived, still)) return;
    g.clock = 1 + index * 0.1;
  }
  private advance(g: Group, dt: number, still: boolean) {
    for (const m of g.members) this.move(g, m, dt, still);
    if (g.mood === 'startled' && g.members.every((m) => m.visible === 0)) g.mood = 'away';
    if (g.mood === 'returning' && g.members.every((m) => !m.path.length && !m.airborne)) g.mood = 'calm';
  }
  private settleIn(snap: Snapshot, place: string) {
    this.place = place;
    this.takeoffs = [];
    const quiet = snap.phase === 'prep';
    this.groups = (residents[snap.map] ?? []).map((animals, i) => ({
      animals,
      mood: 'away',
      members: [],
      clock: quiet ? 0 : settle + i,
      rng: random(snap.config.seed * 31 + snap.map * 977 + i * 7919),
    }));
  }
  /** Shots and blasts since the last look, with how far each one carries. */
  private listen(snap: Snapshot, arrived: boolean) {
    const noises: (Point & { reach: number })[] = [];
    const since = this.tick;
    for (const p of snap.players)
      if (p.lastShot && p.lastShot.tick > since)
        noises.push({
          x: p.x,
          y: p.y,
          z: p.z,
          reach: weapons[p.lastShot.weapon]?.melee ? swordplay : gunshot,
        });
    let newest = this.lastEffect;
    for (const f of snap.effects) {
      if (f.id <= this.lastEffect) continue;
      newest = max(newest, f.id);
      if (loud.has(f.kind)) noises.push({ x: f.x, y: f.y, z: f.z, reach: blast + f.radius });
    }
    this.lastEffect = newest;
    this.tick = snap.tick;
    // Someone who has just arrived did not hear what happened before.
    return arrived ? [] : noises;
  }
  private danger(
    snap: Snapshot,
    g: Group,
    noises: readonly (Point & { reach: number })[],
  ): Point | undefined {
    const shy = shyness[g.animals.species];
    for (const m of g.members) {
      const near = (p: Point, reach: number) => hypot(p.x - m.x, p.z - m.z) < reach;
      const threat =
        noises.find((n) => near(n, n.reach)) ??
        snap.players.find((p) => p.state !== 'extracted' && p.state !== 'dead' && near(p, shy)) ??
        snap.towers.find((t) => near(t, 1.9));
      if (threat) return threat;
    }
  }
  private nearestGate(g: Group): Point {
    const at = g.home!;
    return this.scene!.lanes.map(([gate]) => gate).reduce((a, b) =>
      hypot(a.x - at.x, a.z - at.z) < hypot(b.x - at.x, b.z - at.z) ? a : b,
    );
  }
  private startle(g: Group, threat: Point, wave: boolean, still: boolean) {
    const { rng } = g;
    g.mood = 'startled';
    g.clock = settle + rng() * 4;
    const flying = g.animals.species === 'bird';
    // A wave is heard from afar, so the groups leave one after another.
    const wait = wave ? 0.3 + rng() * 2.2 : 0;
    const route = flying || still ? [] : this.ground!.escape(g.members[0], threat);
    for (const [i, m] of g.members.entries()) {
      // A bird that was still gliding in turns away at once.
      m.delay = m.airborne ? 0 : wait + (flying ? 0.05 + rng() * 0.45 : 0.25 + i * 0.16 + rng() * 0.2);
      m.heading = atan2(m.x - threat.x, m.z - threat.z) + (rng() - 0.5) * 1.3;
      m.climb = 0;
      m.age = rng();
      m.from = { x: m.x, y: m.y, z: m.z };
      m.path = route.length ? this.alongside(route, m, i) : [];
      // On a wave the whole herd looks at the gate first.
      if (!flying && !still) m.yaw += turn(m.yaw, m.heading + PI) * 0.35;
    }
    if (flying) this.takeoffs = [...this.takeoffs.slice(-3), { ...g.members[0].from }];
  }
  /** Keep the herd side by side where there is room for it. */
  private alongside(route: Spot[], m: Member, i: number) {
    const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.15;
    const path = route.slice(1).map((p, k) => {
      const a = route[k];
      const l = hypot(p.x - a.x, p.z - a.z) || 1;
      const q = { x: p.x + ((p.z - a.z) / l) * side, z: p.z - ((p.x - a.x) / l) * side };
      return this.ground!.open(q.x, q.z, true) ? q : p;
    });
    const start = { x: m.x, z: m.z };
    const rounded = soften([start, ...path]);
    if (this.level(rounded) === rounded.length) return rounded.slice(1);
    const plain = [start, ...route.slice(1)];
    return plain.slice(1, this.level(plain));
  }
  /** How many points of a route can be walked without a sudden step up or down. */
  private level(path: readonly Spot[]) {
    let y = this.footing(path[0].x, path[0].z);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const n = Math.ceil(hypot(b.x - a.x, b.z - a.z) / 0.2);
      for (let k = 1; k <= n; k++) {
        const next = this.footing(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
        if (Math.abs(next - y) > 0.4) return i;
        y = next;
      }
    }
    return path.length;
  }
  /** Find somewhere peaceful and come back to it. */
  private welcome(snap: Snapshot, g: Group, index: number, arrived: boolean, still: boolean) {
    const spots = this.findHome(snap, g, index);
    if (!spots) return false;
    const { species, coat, tip } = g.animals;
    const { rng } = g;
    const walking = species !== 'bird';
    const route = walking ? this.ground!.escape(spots[0]) : [];
    if (walking && !route.length) return false;
    const back = [...route].reverse();
    const instant = arrived || still;
    const bearing = walking ? 0 : this.approach(spots[0], rng);
    g.home = spots[0];
    g.mood = instant ? 'calm' : 'returning';
    g.members = spots.map((home, i) => {
      const y = this.footing(home.x, home.z);
      const a = bearing + (rng() - 0.5) * 0.5;
      const from = { x: home.x + sin(a) * 26, y: y + 15 + rng() * 2, z: home.z + cos(a) * 26 };
      const start = instant ? home : walking ? back[0] : from;
      const m: Member = {
        species,
        coat,
        tip,
        stag: species === 'deer' && i === 0,
        size:
          (species === 'deer' ? [1.08, 0.94, 0.72][i % 3] : 0.88 + rng() * 0.24) *
          (species === 'bird' ? 0.98 : 1),
        x: start.x,
        y: walking ? this.footing(start.x, start.z) : instant ? y : from.y,
        z: start.z,
        yaw: instant ? rng() * TAU : walking ? 0 : a + PI,
        stride: rng(),
        speed: 0,
        alert: 0,
        airborne: instant || walking ? 0 : 1,
        visible: instant && arrived ? 1 : 0,
        age: rng() * 20,
        home,
        goal: home,
        path: [],
        delay: instant ? 0 : i * (walking ? 0.7 : 0.22) + rng() * 0.3,
        rest: 2 + rng() * 9,
        heading: a,
        climb: 0,
        from,
      };
      if (walking && !instant) {
        const way = [...this.alongside(back, m, i).slice(0, -2), home];
        // Without a clean way in, it simply turns up at home.
        if (this.level([m, ...way]) === way.length + 1) m.path = way;
        else Object.assign(m, home, { y });
        const next = m.path[0] ?? spots[0];
        m.yaw = atan2(next.x - m.x, next.z - m.z);
      }
      return m;
    });
    return true;
  }
  private findHome(snap: Snapshot, g: Group, index: number): Spot[] | undefined {
    const scene = this.scene!,
      ground = this.ground!;
    const { rng, animals } = g;
    const walking = animals.species !== 'bird';
    // The first groups live near the heart of the map, where the party gathers.
    const hub = index < 3 ? scene.spawn : scene.objectives[index % scene.objectives.length];
    const gap = spacing[animals.species];
    for (let attempt = 0; attempt < 48; attempt++) {
      const a = rng() * TAU,
        r = 9 + rng() * (16 + attempt / 2);
      const x = hub.x + sin(a) * r,
        z = hub.z + cos(a) * r;
      if (!ground.open(x, z, walking) || toLane(scene, x, z) < 3.4) continue;
      const clear = (p: Point, reach: number) => hypot(p.x - x, p.z - z) > reach;
      if (
        !clearOfDevices(scene, x, z, 2) ||
        !scene.objectives.every((p) => clear(p, 6)) ||
        !snap.players.every((p) => clear(p, shyness[animals.species] + 4.5)) ||
        !snap.towers.every((p) => clear(p, 4)) ||
        this.groups.some((o) => o !== g && o.home && hypot(o.home.x - x, o.home.z - z) < 7)
      )
        continue;
      const y = ground.top(x, z);
      const spots: Spot[] = [{ x, z }];
      for (let i = 1; i < animals.count * 3 && spots.length < animals.count; i++) {
        const b = i * 2.4 + rng() * 0.6,
          d = gap * (0.8 + 0.2 * i);
        const p = { x: x + sin(b) * d, z: z + cos(b) * d };
        if (
          ground.open(p.x, p.z, walking) &&
          snap.players.every((o) => hypot(o.x - p.x, o.z - p.z) > shyness[animals.species] + 2) &&
          Math.abs(ground.top(p.x, p.z) - y) < 0.3 &&
          !waterAt(scene, p.x, p.z)
        )
          spots.push(p);
      }
      if (spots.length >= animals.count * 0.6) return spots;
    }
  }
  /** Fly in over the lowest roofs. */
  private approach(home: Spot, rng: () => number) {
    const y = this.ground!.top(home.x, home.z);
    let best = 0,
      lowest = Infinity;
    for (let i = 0; i < 6; i++) {
      const a = rng() * TAU;
      let over = 0;
      for (let d = 2; d < 26; d += 2)
        over = max(over, this.ground!.top(home.x + sin(a) * d, home.z + cos(a) * d) - y - glide(d / 26));
      if (over < lowest) {
        lowest = over;
        best = a;
      }
    }
    return best;
  }

  private footing(x: number, z: number) {
    return groundAt(nearby(this.scene!, x, z), x, z);
  }
  private move(g: Group, m: Member, dt: number, still: boolean) {
    m.age += dt;
    const leaving = g.mood === 'startled',
      gone = g.mood === 'away';
    if (still || gone) {
      // Reduced motion: they are there, or they are not, with a short dissolve between.
      m.visible = clamp(m.visible + (dt / 0.4) * (leaving || gone ? -1 : 1));
      m.alert = m.speed = m.airborne = 0;
      m.path = [];
      return;
    }
    const wary = Number(leaving);
    m.alert += (wary - m.alert) * (1 - Math.exp(-dt * 12));
    if (m.delay > 0) {
      m.delay -= dt;
      m.speed = 0;
      return;
    }
    if (m.species === 'bird' && leaving) this.fly(m, dt);
    else if (m.airborne) this.land(m, dt);
    else if (leaving || m.path.length) this.travel(m, dt, leaving);
    else this.potter(m, dt);
  }
  private fly(m: Member, dt: number) {
    m.airborne = min(1, m.airborne + dt * 5);
    m.heading += dt * 0.16 * (m.size > 0.98 ? 1 : -1);
    const roof = max(
      ...[1.5, 3.5, 6].map((d) => this.ground!.top(m.x + sin(m.heading) * d, m.z + cos(m.heading) * d)),
    );
    const blocked = m.y < roof + 0.8;
    const lift = blocked ? 9 : 4.6;
    m.climb += (lift - m.climb) * (1 - Math.exp(-dt * 7));
    const pace = blocked && m.y < roof - 1 ? 1.5 : paces.bird;
    m.speed += (pace - m.speed) * (1 - Math.exp(-dt * 4));
    m.x += sin(m.heading) * m.speed * dt;
    m.z += cos(m.heading) * m.speed * dt;
    m.y += m.climb * dt;
    m.yaw += turn(m.yaw, m.heading) * (1 - Math.exp(-dt * 9));
    // Gone by distance, so a bird that had to climb first is not cut short.
    const away = hypot(m.x - m.from.x, m.z - m.from.z);
    m.visible = clamp((36 - away) / 8);
  }
  private land(m: Member, dt: number) {
    m.climb = min(1, m.climb + dt / flight);
    const u = m.climb,
      left = (1 - u) ** 1.6;
    const y = this.footing(m.home.x, m.home.z);
    const bend = sin(u * PI) * 3;
    const a = atan2(m.from.x - m.home.x, m.from.z - m.home.z);
    const x = m.home.x + sin(a) * 26 * left + cos(a) * bend,
      z = m.home.z + cos(a) * 26 * left - sin(a) * bend;
    m.speed = dt ? hypot(x - m.x, z - m.z) / dt : 0;
    if (m.speed > 0.2) m.yaw += turn(m.yaw, atan2(x - m.x, z - m.z)) * (1 - Math.exp(-dt * 8));
    m.x = x;
    m.z = z;
    m.y = y + glide(left) * ((m.from.y - y) / 15);
    m.visible = clamp(u * 7);
    m.airborne = clamp((1 - u) * 14);
    if (u === 1) {
      m.airborne = m.speed = 0;
      m.climb = 0;
    }
  }
  private travel(m: Member, dt: number, leaving: boolean) {
    const pace = leaving ? paces[m.species] : paces[m.species] * 0.3;
    m.speed += (pace - m.speed) * (1 - Math.exp(-dt * (leaving ? 5 : 3)));
    this.walk(m, m.speed * dt, dt);
    if (!leaving) {
      m.visible = min(1, m.visible + dt * 1.2);
      return;
    }
    let left = 0;
    for (let i = 0, a: Spot = m; i < m.path.length; a = m.path[i++])
      left += hypot(m.path[i].x - a.x, m.path[i].z - a.z);
    // A cornered animal has no way out. It dissolves where it stands.
    m.visible = min(m.visible, max(clamp(left / 5), m.visible - dt * 2));
  }
  private walk(m: Member, metres: number, dt: number) {
    while (metres > 0 && m.path.length) {
      const [next] = m.path;
      const dx = next.x - m.x,
        dz = next.z - m.z,
        d = hypot(dx, dz);
      const go = min(d, metres);
      if (d > 0.01) {
        m.yaw += turn(m.yaw, atan2(dx, dz)) * (1 - Math.exp(-dt * 10));
        m.x += (dx / d) * go;
        m.z += (dz / d) * go;
        m.stride += go;
      }
      metres -= go;
      m.y = this.footing(m.x, m.z);
      if (go === d) m.path.shift();
    }
  }
  /** Feed for a while, then wander a few steps. */
  private potter(m: Member, dt: number) {
    m.visible = min(1, m.visible + dt * 2);
    m.rest -= dt;
    const dx = m.goal.x - m.x,
      dz = m.goal.z - m.z,
      d = hypot(dx, dz);
    if (d > 0.06) {
      const aim = turn(m.yaw, atan2(dx, dz));
      m.yaw += aim * (1 - Math.exp(-dt * 4));
      // Turn first. Nothing walks sideways.
      const pace = strolls[m.species] * clamp(1.3 - Math.abs(aim));
      m.speed += (pace - m.speed) * (1 - Math.exp(-dt * 6));
      const go = min(d, m.speed * dt);
      m.x += (dx / d) * go;
      m.z += (dz / d) * go;
      m.y = this.footing(m.x, m.z);
      m.stride += go;
      m.rest = max(m.rest, 2.5);
      return;
    }
    m.speed *= Math.exp(-dt * 8);
    if (m.rest > 0) return;
    const roll = m.age * 12.9898;
    const a = roll % TAU,
      r = spacing[m.species] * 0.45;
    const goal = { x: m.home.x + sin(a) * r, z: m.home.z + cos(a) * r };
    const level = this.ground!.top(m.home.x, m.home.z);
    if (
      this.level([m, goal]) === 2 &&
      this.ground!.open(goal.x, goal.z, m.species !== 'bird') &&
      Math.abs(this.ground!.top(goal.x, goal.z) - level) < 0.3
    )
      m.goal = goal;
    m.rest = 3 + (roll % 7);
  }
}
/** Height of the way in, over its share still to fly. */
function glide(left: number) {
  return 15 * left ** 1.25;
}
