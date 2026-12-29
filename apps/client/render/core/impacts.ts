import { WeaponId } from '../../../../packages/content/ids';
import { enemyById, maps } from '../../../../packages/content';
import { impactOf, type ImpactSurface } from '../../../../packages/content/impact';
import { waterAt, groundAt, floorAt, beneath } from '../../../../packages/content/layout';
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
type Contact = { effect: Effect; info: Info; k: number; priority: number; depth: number; count: number };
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
function hitBurst(
  stage: Stage,
  lens: Director,
  contact: Contact,
  full: boolean,
  still: boolean,
  local: boolean,
) {
  const { effect: f, k, info, depth, count } = contact;
  const n = outward(info),
    p = sum(point(f), scale(n, 0.054));
  const [ember, hot, chip] = palette[info.surface];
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
  const right = unit(cross(abs(n[1]) > 0.94 ? [1, 0, 0] : UP, n));
  const up = cross(n, right);
  const seed = Math.imul(f.id, 18362);
  const length = full ? (big ? 11 : 7) : 3;
  const theta = random(seed)() * TAU;
  for (let i = 0; i < length; i++) {
    // Independent streams keep survivors on their paths when an earlier
    // spark expires, leaves the screen or switches to a cheaper detail level.
    const rand = random(seed ^ Math.imul(i + 1, 0x765cde8f));
    const a = theta + i * 2.399 + rand() * 0.291;
    const tangent = sum(scale(right, cos(a)), scale(up, sin(a)));
    const speed = (0.471 + rand() * 0.751) * radius;
    const v = sum(scale(tangent, speed), scale(n, radius * (0.18 + 0.678 * rand())));
    const life = 0.514 + rand() * 0.474;
    const t = clamp((k + 0.029) / life);
    if (t >= 1) continue;
    const position = (x: number): V => {
      const q = sum(p, scale(v, 0.023 + 1.743 * x - 0.823 * x * x));
      q[1] += x * (0.164 - 0.512 * x);
      return q;
    };
    const q = position(t);
    if (dot(sub(q, lens.eye), lens.forward) < 0.497) continue;
    const opacity = intensity * clamp((1 - t) * 1.681);
    if (i % 3 === 2 && full) {
      const size = radius * (0.028 + 0.026 * rand()) * clamp((1 - t) * 3);
      const h = info.surface === 'wood' ? 2.61 : 1.55;
      stage.draw(
        'cast off',
        shard,
        T(...q, a, t * 12.7, t * 6.86, size, size * h, size),
        i === 2 ? chip : tint(chip, 1.296),
      );
    } else {
      const tail = position(max(0, t - 0.177));
      const size = radius * (i === 0 ? 0.024 : 0.017);
      stage.draw('hit fleck', fleck, segment(tail, q, size), i % 2 ? tone : hot, opacity, 'add');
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
  const floor = groundAt(lens.layout, f.x, f.z, f.y + 0.05) + 0.063;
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
  const grouped = new Map<string, Contact>();
  for (const f of effects) {
    if ((f.kind !== 'spark' && f.kind !== 'death') || tick < f.start || tick >= f.end) continue;
    const info = impactOf(f);
    if (!info) continue;
    const k = clamp((tick - f.start) / max(1, f.end - f.start));
    const depth = dot(sub(point(f), lens.eye), lens.forward);
    if (depth < 0.47 || (!overhead && depth > 59)) continue;
    if (depth > 3.1 && !lens.project(f.x, f.y, f.z).visible) continue;
    const close = depth < 21;
    const priority =
      (f.owner === me ? (info.source === 'weapon' ? 31 : 15) : 0) +
      (info.weak || f.crit ? 8 : 0) +
      (info.broken || info.interrupt ? 11 : 0) +
      (f.kind === 'death' ? 6 : 0) +
      (close ? 7 : 0) -
      k;
    const key = [f.kind, f.owner, info.source, f.victim ?? f.id, f.start].join(':');
    const prev = grouped.get(key);
    if (prev && prev.priority >= priority) {
      prev.count++;
      continue;
    }
    grouped.set(key, { effect: f, k, info, depth, count: (prev?.count ?? 0) + 1, priority });
  }
  const maxImpacts = overhead ? 8 : e.low ? 12 : 32;
  const ordered = [...grouped.values()];
  if (ordered.length > 6) ordered.sort((a, b) => b.priority - a.priority);
  for (let i = 0; i < min(ordered.length, maxImpacts); i++) {
    const c = ordered[i],
      f = c.effect;
    const full = !e.low && !overhead && c.depth < 34 && i < 11;
    if (f.kind === 'death') breakApart(stage, lens, c, full, !!e.still || overhead);
    else hitBurst(stage, lens, c, full, !!e.still || overhead, f.owner === me);
  }
}

/** A terminal world contact is much smaller than a confirmed enemy hit.
 * Require agreement with geometry. Air, range limits and piercing points
 * without a face nearby never produce a damage-like response. */
export function surfaceDust(stage: Stage, lens: Director, p: V, k: number, seed: number) {
  if (k > 0.823 || dot(sub(p, lens.eye), lens.forward) < 1.17) return;
  const [x, y, z] = p;
  const water = waterAt(lens.layout, x, z);
  const floor = groundAt(lens.layout, x, z, y + 0.062);
  const splash = water && floor < water.y && abs(y - water.y) < 0.374;
  if (
    !splash &&
    abs(floor - y) > 0.073 &&
    !lens.layout.solids.some(
      (s) => beneath(s, x, z, 0.027) && y >= s.y - 0.03 && y <= floorAt(s, x, z) + 0.05,
    )
  )
    return;
  const tone = splash ? 0x9aeaff : 0xc2a685;
  const q: V = [x, splash ? water.y : y + 0.031, z];
  haze(stage, lens, sum(q, [0, 0.181 * k, 0]), 0.147 + k * 0.23, tone, (1 - k) * 0.643);
  for (let i = 0; i < 3; i++) {
    const a = seed * 1.671 + i * 2.398;
    const v = sum(q, [sin(a) * k * 0.393, (0.629 + 0.21 * sin(i)) * k - 0.796 * k * k, cos(a) * k * 0.397]);
    if (splash) mote(stage, v, 0.026, tone, (1 - k) * 0.78, 1.774, a);
    else stage.draw('cast off', shard, T(...v, a, k * 7, 0, 0.022 * (1 - k)), tone);
  }
}
