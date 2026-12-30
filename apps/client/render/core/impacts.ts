import { CombatBudget } from './combat-budget';
import { noise } from './combat-motion';
import { surfaceAt, surfaces } from './surface-response';
import { weaponImpact } from './weapon-impact';
import { WeaponId } from '../../../../packages/content/ids';
import { enemyById, maps } from '../../../../packages/content';
import { impactOf, type ImpactSurface } from '../../../../packages/content/impact';
import { groundAt } from '../../../../packages/content/layout';
import { nearby } from './footing';
import type { Effect } from '../../../../packages/sim/types';
import type { Director } from './camera';
import type { Stage, Environment } from './pipeline';
import { halo, mote } from '../world/ambient';
import { shotTone, haze } from '../actors/arms';
import {
  type V,
  type Sculpt,
  type M,
  T,
  Mat,
  O,
  UP,
  TAU,
  clamp,
  scale,
  dot,
  cross,
  sub,
  sum,
  unit,
  sin,
  cos,
  random,
  point,
  abs,
  min,
  max,
  segment,
  blend,
  tint,
} from './sculpt';

type Info = NonNullable<ReturnType<typeof impactOf>>;
type Contact = {
  effect: Effect;
  info: Info;
  k: number;
  priority: number;
  depth: number;
  count: number;
  owner?: string;
};
// Reuse the best 32 contacts, even in a snapshot with hundreds of pellets.
// The compact impact is immutable across deltas. Verify its value on lookup
// so the same id in another mission can never reuse an old material or yaw.
class ContactPool {
  readonly ordered: Contact[] = [];
  private bits = new Int32Array(512).fill(-1);
  private decoded: Info[] = [];
  info(f: Effect) {
    if (f.impact == null) return;
    const index = f.id & 511;
    if (this.bits[index] !== f.impact) {
      this.decoded[index] = impactOf(f)!;
      this.bits[index] = f.impact;
    }
    return this.decoded[index];
  }
}
const contactPools = new WeakMap<Director, ContactPool>();
const white = 0xffffff;
const palette: Record<ImpactSurface, [number, number, number]> = {
  shield: [0x67d9ff, 0xd4faff, 0x5979ae],
  armor: [0xff9a39, 0xffeb9b, 0x8a98ab],
  wood: [0xffc767, 0xffe6b3, 0xba7843],
  flesh: [0xff7350, 0xffcf78, 0xc34042],
};
function outward(hit: Info): V {
  return [-sin(hit.yaw) * cos(hit.pitch), -sin(hit.pitch), -cos(hit.yaw) * cos(hit.pitch)];
}

function shard(s: Sculpt) {
  s.loft(
    [
      [
        [-0.64, -0.79, 0.42],
        [0.69, -0.54, 0.41],
        [-0.13, 1.12, 0.28],
      ],
      [
        [-0.49, -0.69, -0.38],
        [0.47, -0.54, -0.43],
        [0.285, 0.542, -0.41],
      ],
    ],
    0xfff0cc,
    Mat.Metal,
    false,
    true,
    0xb7bac4,
  );
}
function fleck(s: Sculpt) {
  s.lathe(
    O,
    [
      [0, 0.03],
      [0.773, 0.87],
      [1, 0.07],
    ],
    0xc78346,
    Mat.Mark,
    4,
    false,
    false,
    0xffffff,
  );
}
function glint(s: Sculpt) {
  for (let i = 0; i < 8; i++) {
    const a = (TAU * i) / 8.0;
    const r = [1, 0.337, 0.538, 0.392, 0.901, 0.413, 0.681, 0.466][i];
    const w = i % 2 ? 0.035 : 0.065;
    s.group(T(0, 0, 0, 0, 0, a), () => {
      s.tri([-w, 0.074, 0], [w, 0.074, 0], [0, r, 0], white, Mat.Mark);
    });
  }
}
function fracture(s: Sculpt) {
  for (let i = 0; i < 6; i++) {
    const a = (TAU * i) / 6;
    s.ring(O, 1, 0.059, white, Mat.Mark, 1, a + 0.031, a + 1.013);
    s.ring(O, 0.748, 0.031, white, Mat.Mark, 3, a + 0.067, a + 0.482);
  }
}
function shine(stage: Stage, lens: Director, p: V, angle: number, r: number, c: number, opacity: number) {
  const u = lens.right,
    v = lens.up;
  const x = sum(scale(u, r * cos(angle)), scale(v, r * sin(angle)));
  const y = sum(scale(v, r * cos(angle)), scale(u, -r * sin(angle)));
  const n = lens.forward;
  const m: M = [x[0], y[0], n[0], p[0], x[1], y[1], n[1], p[1], x[2], y[2], n[2], p[2]];
  stage.draw('contact flash', glint, m, c, opacity, 'add');
}
function fragment(pass: CombatBudget | undefined, p: V, dx: number, dy: number, dz: number, k: number): V {
  const d = 0.023 + 1.743 * k - 0.823 * k * k;
  const x = p[0] + dx * d,
    y = p[1] + dy * d + k * (0.164 - 0.512 * k),
    z = p[2] + dz * d;
  return pass ? pass.point(x, y, z) : [x, y, z];
}

function hitBurst(
  stage: Stage,
  lens: Director,
  contact: Contact,
  full: boolean,
  still: boolean,
  local: boolean,
) {
  const { effect: f, k, info, depth, count } = contact;
  const pass = stage instanceof CombatBudget ? stage : undefined;
  if (still && k >= 0.4) return;
  const n = outward(info),
    p = sum(point(f), scale(n, 0.054));
  const [ember] = palette[info.surface];
  const tone = info.guard
    ? ember
    : f.crit || info.weak
      ? 0xffbe38
      : f.element
        ? shotTone(-1, f.element)
        : ember;
  const priority = !!f.crit || info.weak || info.broken || info.interrupt;
  const big =
    priority ||
    info.weapon === WeaponId.SniperRifle ||
    info.weapon === WeaponId.Greatsword ||
    info.weapon === WeaponId.Hammer;
  const intensity = (local ? 1 : 0.683) * (still ? 0.571 : 1) * clamp((depth - 0.396) / 1.56);
  const reach = min(1.46, depth * Math.tan(lens.fov * 0.5) * 0.573);
  const scaleByDepth = min(reach, 0.817 + depth * 0.032);
  const radius = scaleByDepth * (big ? 1.179 : 0.869) * min(1.289, 1 + (count - 1) * 0.079);
  const power = clamp(1.21 - k * 3.1) * intensity;
  if (power > 0) {
    const whiteHot = blend(tone, 0xfff7db, 0.591);
    shine(stage, lens, p, f.id * 0.469, (still ? 0.19 : 0.374 + 0.451 * k) * radius, whiteHot, power * 0.946);
    halo(stage, lens, p, 0.463 * radius, tone, power * 0.596);
    if (full && !still) stage.light(sum(p, scale(n, 0.156)), tone, 0.832 * radius, power * 1.58);
  }
  if (pass && info.source === 'weapon' && (full || local)) {
    weaponImpact(pass, info, p, f, k, radius, tone, intensity);
  }
  if (still) return;
  if (info.guard || info.broken || info.interrupt) {
    const r = radius * (0.206 + 0.476 * (1 - (1 - k) ** 3));
    stage.draw(
      'broken facets',
      fracture,
      segment(p, sum(p, n), r),
      info.broken ? 0xffdca1 : info.interrupt ? 0xcd8bff : tone,
      clamp(1.46 - 2 * k) * intensity * 0.861,
      'add',
    );
  }
  hitFragments(stage, lens, pass, contact, p, n, tone, intensity, radius, big, full, local);
}

function hitFragments(
  stage: Stage,
  lens: Director,
  pass: CombatBudget | undefined,
  contact: Contact,
  p: V,
  n: V,
  tone: number,
  intensity: number,
  radius: number,
  big: boolean,
  full: boolean,
  local: boolean,
) {
  const { effect: f, k, info } = contact;
  const [, hot, chip] = palette[info.surface];
  const right = unit(cross(abs(n[1]) > 0.94 ? [1, 0, 0] : UP, n));
  const up = cross(n, right);
  const seed = Math.imul(f.id, 18362);
  const length = full ? (big ? 11 : 7) : pass?.crowded && !local ? 1 : 3;
  const theta = noise(seed, 0) * TAU;
  for (let i = 0; i < length; i++) {
    // Independent streams keep survivors on their paths when an earlier
    // spark expires, leaves the screen or switches to a cheaper detail level.
    const id = seed ^ Math.imul(i + 1, 0x765cde8f);
    const life = 0.514 + noise(id, 3) * 0.474;
    const t = clamp((k + 0.029) / life);
    if (t >= 1) continue;
    const a = theta + i * 2.399 + noise(id, 0) * 0.291;
    const speed = (0.471 + noise(id, 1) * 0.751) * radius;
    const x = cos(a) * speed,
      y = sin(a) * speed,
      z = radius * (0.18 + 0.678 * noise(id, 2));
    const dx = right[0] * x + up[0] * y + n[0] * z;
    const dy = right[1] * x + up[1] * y + n[1] * z;
    const dz = right[2] * x + up[2] * y + n[2] * z;
    const q = fragment(pass, p, dx, dy, dz, t);
    if (
      (q[0] - lens.eye[0]) * lens.forward[0] +
        (q[1] - lens.eye[1]) * lens.forward[1] +
        (q[2] - lens.eye[2]) * lens.forward[2] <
      0.497
    )
      continue;
    const opacity = intensity * clamp((1 - t) * 1.681);
    if (i % 3 === 2 && full) {
      const size = radius * (0.028 + 0.026 * noise(id, 4)) * clamp((1 - t) * 3);
      const h = info.surface === 'wood' ? 2.61 : 1.55;
      stage.draw(
        'cast off',
        shard,
        T(...q, a, t * 12.7, t * 6.86, size, size * h, size, pass?.matrix()),
        i === 2 ? chip : tint(chip, 1.296),
      );
    } else {
      const tail = fragment(pass, p, dx, dy, dz, max(0, t - 0.177));
      const size = radius * (i === 0 ? 0.024 : 0.017);
      stage.draw(
        'hit fleck',
        fleck,
        pass ? pass.between(tail, q, size) : segment(tail, q, size),
        i % 2 ? tone : hot,
        opacity,
        'add',
      );
    }
  }
  if (full && k > 0.06 && k < 0.791 && (info.surface === 'wood' || info.surface === 'armor' || info.broken))
    haze(
      stage,
      lens,
      sum(p, [0, 0.277 * k, 0]),
      radius * (k * 0.526 + 0.113),
      chip,
      intensity * 0.453 * (1 - k),
    );
}

function breakApart(stage: Stage, lens: Director, contact: Contact, full: boolean, still: boolean) {
  const { k, info, effect: f, depth } = contact;
  const boss = info.boss >= 0;
  const h = (boss ? maps[info.boss] : enemyById[info.kind])?.height ?? 1.8;
  const height = min(h, 3.713);
  const p: V = [f.x, f.y - 0.65 + 0.469 * height, f.z];
  const radius = min(height * 0.548, depth * Math.tan(lens.fov / 2) * 0.421);
  const tone = f.element ? shotTone(-1, f.element) : boss ? 0xffce68 : 0x63ffe5;
  const alpha = (1 - k) ** 1.43 * clamp((depth - 0.617) / 1.435);
  if (still) {
    halo(stage, lens, p, radius * 0.537, tone, alpha * 0.349);
    return;
  }
  const d = scale(outward(info), -1);
  const shards = full ? (boss ? 15 : 7) : 2;
  const floor = groundAt(nearby(lens.layout, f.x, f.z), f.x, f.z, f.y + 0.05) + 0.063;
  for (let i = 0; i < shards; i++) {
    const rand = random(Math.imul(f.id, 7919) ^ Math.imul(i + 1, 0x4165bdb9));
    const a = i * 2.399 + rand() * 0.582;
    const lifetime = 0.556 + 0.437 * rand();
    const t = k / lifetime;
    if (t >= 1) continue;
    const r = radius * (0.293 + (0.731 + 0.527 * rand()) * (2 * t - t * t));
    const q = sum(sum(p, scale(d, radius * (0.189 + 0.653 * t))), [sin(a) * r, 0, cos(a) * r]);
    const dy = (rand() - 0.491) * height * 0.53;
    const lift = 0.572 + 1.052 * rand();
    q[1] += dy + lift * t - 2.614 * t * t;
    if (q[1] < floor) {
      const speed = Math.sqrt(lift * lift + 10.456 * max(0, p[1] + dy - floor));
      const elapsed = t - (lift + speed) / 5.228;
      q[1] = floor + max(0, elapsed * (speed * 0.327 - 2.614 * elapsed));
    }
    if (dot(sub(q, lens.eye), lens.forward) < 0.667) continue;
    const size = radius * (0.047 + rand() * 0.067) * clamp((1 - t) * 2.09);
    stage.draw(
      'cast off',
      shard,
      T(...q, a + 7.61 * t, 8.35 * t, 14.57 * t, size, size * 1.412, size),
      i % 3 === 0 ? 0xe7a542 : palette[info.surface][2],
    );
  }
  const count = full ? (boss ? 13 : 7) : 3;
  for (let i = 0; i < count; i++) {
    const a = i * 2.399 + k * 2.871;
    const t = clamp(k * 1.228 - i * 0.021);
    const r = (0.233 + 0.477 * sin(i * 1.77) ** 2) * radius * (1 - 0.871 * t);
    const q = sum(p, [r * sin(a), (t ** 1.381 * 1.435 + 0.256 * sin(i * 3.141941 + 1)) * height, r * cos(a)]);
    mote(stage, q, (0.028 + 0.037 * sin(4.333 * i) ** 2) * radius, tone, alpha, 1.827, a, 0.217);
  }
  if (full) halo(stage, lens, sum(p, [0, k * height, 0]), radius * 0.432, tone, alpha * 0.374);
}

function hitPriority(f: Effect, info: Info, me: string, depth: number, k: number) {
  const close = depth < 21;
  return (
    (f.owner === me ? (info.source === 'weapon' ? 31 : 15) : 0) +
    (info.weak || f.crit ? 8 : 0) +
    (info.broken || info.interrupt ? 11 : 0) +
    (f.kind === 'death' ? 6 : 0) +
    (close ? 7 : 0) -
    k
  );
}

function insertContact(
  ordered: Contact[],
  length: number,
  maxImpacts: number,
  f: Effect,
  info: Info,
  priority: number,
  depth: number,
  k: number,
  owner: string | undefined,
) {
  let slot = 0;
  for (; slot < length; slot++) {
    const prev = ordered[slot],
      p = prev.effect;
    if (
      (p.victim ?? p.id) === (f.victim ?? f.id) &&
      p.start === f.start &&
      p.kind === f.kind &&
      prev.owner === owner &&
      prev.info.source === info.source
    )
      break;
  }
  const matched = slot < length;
  if (matched) {
    const prev = ordered[slot];
    if (f.id !== prev.effect.id) prev.count++;
    if (prev.priority >= priority) return length;
  } else if (length === maxImpacts) {
    slot = length - 1;
    if (ordered[slot].priority >= priority) return length;
  } else length++;
  const row = ordered[slot] ?? { effect: f, info, k, priority, depth, count: 1 };
  if (!matched) row.count = 1;
  row.effect = f;
  row.info = info;
  row.k = k;
  row.priority = priority;
  row.depth = depth;
  row.owner = owner;
  while (slot && ordered[slot - 1].priority < priority) {
    ordered[slot] = ordered[slot - 1];
    slot--;
  }
  ordered[slot] = row;
  return length;
}

function collectContacts(
  pool: ContactPool,
  lens: Director,
  effects: Effect[],
  tick: number,
  me: string,
  overhead: boolean,
  crowded: boolean,
  maxImpacts: number,
) {
  let length = 0;
  const { eye, forward, right, up } = lens;
  const tangent = Math.tan(lens.fov * 0.5);
  const aspect = lens.width / lens.height;
  for (const f of effects) {
    if ((f.kind !== 'spark' && f.kind !== 'death') || tick < f.start || tick >= f.end) continue;
    const x = f.x - eye[0],
      y = f.y - eye[1],
      z = f.z - eye[2];
    const depth = x * forward[0] + y * forward[1] + z * forward[2];
    if (depth < 0.47 || (!overhead && depth > 59)) continue;
    if (
      depth > 3.1 &&
      (abs(x * right[0] + y * right[1] + z * right[2]) > depth * tangent * aspect ||
        abs(x * up[0] + y * up[1] + z * up[2]) > depth * tangent)
    )
      continue;
    const info = pool.info(f);
    if (!info) continue;
    const k = clamp((tick - f.start) / max(1, f.end - f.start));

    const priority = hitPriority(f, info, me, depth, k);
    const owner = crowded && f.owner !== me && info.source !== 'weapon' ? '' : f.owner;
    length = insertContact(pool.ordered, length, maxImpacts, f, info, priority, depth, k, owner);
  }
  return length;
}

/** Coalesce pellets before spending any particle budget. New, nearby player
 * hits win over peripheral volleys. All hit positions and kill decisions
 * come from the server. No prediction can produce a damage response. */
export function confirmedContacts(
  stage: Stage,
  lens: Director,
  e: Environment,
  tick: number,
  effects: Effect[],
  me: string,
  overhead = false,
) {
  const pass = stage instanceof CombatBudget ? stage : undefined;
  const low = e.low || pass?.level === 0;
  const crowded = !!pass?.crowded;
  const maxImpacts = overhead || e.still ? 8 : low ? (crowded ? 7 : 12) : crowded ? 12 : 32;
  let pool = contactPools.get(lens);
  if (!pool) {
    pool = new ContactPool();
    contactPools.set(lens, pool);
  }
  const { ordered } = pool;
  const length = collectContacts(pool, lens, effects, tick, me, overhead, crowded, maxImpacts);
  for (let i = 0; i < length; i++) {
    const c = ordered[i],
      f = c.effect;
    const full = !low && !overhead && c.depth < 34 && i < (crowded ? (pass?.level === 1 ? 2 : 4) : 11);
    pass?.source(
      c.info.source === 'defense' ? 0.15 : c.info.source === 'pet' ? 0.35 : f.owner === me ? 0.5 : 0.25,
      1,
      f.owner !== me || c.info.source === 'defense',
    );
    if (f.kind === 'death') breakApart(stage, lens, c, full, !!e.still || overhead);
    else hitBurst(stage, lens, c, full, !!e.still || overhead, f.owner === me);
  }
  pass?.source(0.5);
}

/** A terminal world contact is much smaller than a confirmed enemy hit.
 * Require agreement with geometry. Air, range limits and piercing points
 * without a face nearby never produce a damage-like response. */
export function surfaceDust(stage: Stage, lens: Director, p: V, k: number, seed: number) {
  if (k > 0.823 || dot(sub(p, lens.eye), lens.forward) < 1.17) return;
  const map = stage instanceof CombatBudget ? stage.map : Number(lens.layoutKey.split('/')[0]);
  const hit = surfaceAt(lens.layout, map, ...p);
  if (!hit.supported) return;
  const preset = surfaces[hit.type];
  const q = hit.point;
  haze(stage, lens, sum(q, scale(hit.normal, 0.181 * k)), 0.147 + k * 0.23, preset.dust, (1 - k) * 0.643);
  for (let i = 0; i < 3; i++) {
    const a = seed * 1.671 + i * 2.398;
    const v = sum(q, scale(hit.normal, (0.629 + 0.21 * sin(i)) * k - 0.65 * k * k));
    v[0] += sin(a) * k * 0.393;
    v[2] += cos(a) * k * 0.397;
    const w = 0.034 * (1 - k);
    const m = T(...v, a, k * 7, 0, w, w * preset.length, w);
    if (stage instanceof CombatBudget) stage.put(preset.debris, m, preset.chip, 1 - k);
    else stage.draw(preset.debris.key, preset.debris.mesh, m, preset.chip, 1 - k, preset.debris.layer);
  }
}
