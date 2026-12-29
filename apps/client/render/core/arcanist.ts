import { AbilityId } from '../../../../packages/content/ids';
import type { Effect } from '../../../../packages/sim/types';
import type { Anchor } from '../actors/arms';
import type { CombatBudget } from './combat-budget';
import { ease, glow, noise, out, polar, puff } from './combat-motion';
import {
  arcaneRune,
  coal,
  fallingStar,
  eddy,
  flame,
  gleam,
  prism,
  rubble,
  shard,
  spark,
  voidHeart,
} from './combat-shapes';
import { detonate } from './detonation';
import { flare, infuse, lightning, palette } from './elemental';
import { tracer } from './ribbons';
import { PI, TAU, sin, cos, clamp, min, max, atan2, abs } from './sculpt';
import { boundary, contactAt, cracks, rangeStroke, surfaceHeight } from './surface-response';

export function arcanistSkill(id?: number) {
  return (
    id === AbilityId.Hoarfrost ||
    id === AbilityId.ForkedSpark ||
    id === AbilityId.SunPrism ||
    id === AbilityId.Singularity ||
    id === AbilityId.FallingStar
  );
}
const colors: Record<number, number> = {
  [AbilityId.Hoarfrost]: 0x7deaff,
  [AbilityId.ForkedSpark]: 0xb68bff,
  [AbilityId.SunPrism]: 0xffca4e,
  [AbilityId.Singularity]: 0xcb75ff,
  [AbilityId.FallingStar]: 0xff9441,
};

function castOrigin(anchor?: Anchor) {
  return anchor?.palm ?? anchor?.hand;
}

// Only the cast socket follows the actor. A delayed or persistent effect
// keeps its original position, even after a change of hero or disconnection.
function release(pass: CombatBudget, f: Effect, anchor: Anchor | undefined, k: number) {
  const age = pass.tick - f.start;
  const color = colors[(f.ultimate ?? f.ability)!];
  const palm = castOrigin(anchor);
  if (f.ability === AbilityId.ForkedSpark && f.to && age < 8) {
    const start = palm ?? pass.point(f.x, f.y + 0.74, f.z);
    const end = pass.point(f.to.x, f.to.y, f.to.z);
    lightning(pass, start, end, f.id, age / 8, 0.031, color, pass.strength * ease((8 - age) / 4), true, 0.72);
  }
  if (!palm || pass.quiet) return;
  const a = ease((1 - k) * 1.84) * pass.strength;
  const r = (f.ultimate === AbilityId.FallingStar ? 0.26 : 0.19) * (0.48 + 0.52 * sin(k * PI));
  if (f.owner === pass.me || !pass.crowded || pass.level === 2) glow(pass, palm, 2.1 * r, color, a * 0.94);
  pass.put(gleam, pass.billboard(...palm, r, r * 1.14), color, a);
  if (pass.detailed) {
    for (let i = 0; i < 4; i++) {
      const q = polar(pass, palm, (i * PI) / 2 + k * 5.2, r * (1.15 - k), 0.11 * cos(i * 1.47 + k * 4.8));
      pass.put(spark, pass.between(q, palm, 0.012), color, a);
    }
  }
}

function spireCount(pass: CombatBudget) {
  if (!pass.detailed) return pass.crowded ? 6 : 9;
  return pass.level === 2 ? 19 : 14;
}

// The low ice shelf grows first. Taller, uneven spires rise farther from
// the centre, leaving a gap in the foreground to read the frozen targets.
function glacier(pass: CombatBudget, f: Effect, k: number, field: boolean) {
  const scene = pass.lens.layout;
  const r = f.radius;
  const hit = contactAt(pass, f.x, f.y, f.z);
  const p = hit.point;
  const t = pass.quiet ? 0.46 : k;
  const power = pass.strength * ease((1 - k) * (field ? 6 : 3.26));
  const color = palette.ice;
  boundary(pass, p, r, color, power * 0.41);
  if (!field) flare(pass, p, color, k, r * 0.61, power);
  const detail = pass.detailed;
  const n = spireCount(pass);
  const radius = min(field ? 6.28 : 5.44, r * 0.91);
  const offset = noise(f.id, 0) * TAU;
  for (let i = 0; i < n; i++) {
    const id = f.id * 113 + i;
    // Distribute the primary six crystals around the outer shelf first.
    // Remaining spires use a spiral with staggered growth.
    const crown = i < 6;
    const a = offset + (crown ? (i * PI) / 3 + 0.14 * noise(id, 2) : i * 2.399);
    const u = crown ? 0.76 + 0.22 * noise(id, 1) : noise(id, 1);
    const d = radius * (0.39 + 0.58 * u);
    const age = pass.quiet ? 0.42 : clamp((t - 0.117 * u - 0.029 * noise(id, 2)) * 1.24);
    const growth = out(age * 3.43);
    if (growth < 0.003) continue;
    const q = polar(pass, p, a, d);
    const h = surfaceHeight(scene, pass.map, q[0], q[2], p[1]);
    if (!Number.isFinite(h) || abs(h - p[1]) > 2.86) continue;
    q[1] = h - 0.022;
    const near = clamp(0.06 - 0.88 * (sin(a) * pass.lens.forward[0] + cos(a) * pass.lens.forward[2]));
    const height =
      (crown ? 2.49 + 1.09 * noise(id, 3) : 0.79 + 1.53 * noise(id, 3)) *
      min(1, r / 3.2) *
      (1 - 0.72 * near) *
      (field ? 0.72 : 1);
    const length = height * growth * (0.79 + 0.21 * ease((1 - k) * 3));
    const w = length * (0.152 + 0.083 * noise(id, 4));
    const lean = crown ? 0.15 + 0.17 * noise(id, 5) : 0.18 + u * 0.48;
    pass.put(
      shard,
      pass.pose(...q, a, lean, -0.16 + noise(id, 5) * 0.27, w, length, w),
      0xe6fcff,
      power * 0.91,
    );
    if (!pass.crowded && (i < 7 || detail)) cracks(pass, hit, a, d * growth, 0x68dfff, power * 0.9);
    if (detail) {
      const twin = polar(pass, q, a + PI * 0.58, w, 0);
      pass.put(
        shard,
        pass.pose(...twin, a + 0.841, lean + 0.29, 0, w * 0.69, length * 0.64, w * 0.72),
        0xaddfff,
        power * 0.84,
      );
      if (crown) {
        const slant = polar(pass, q, a - PI * 0.53, w * 0.69);
        pass.put(
          shard,
          pass.pose(...slant, a - 0.91, lean + 0.49, -0.23, w * 0.56, length * 0.58, w * 0.52),
          0x92d8ff,
          power,
        );
        const spray = polar(pass, q, a, 0.28 + 0.89 * age, length * (0.88 + 0.34 * sin(PI * age)));
        pass.put(
          spark,
          pass.pose(...spray, a, lean + 0.47, 0, 0.027, 0.48, 0.027),
          0x65dfff,
          power * ease((1 - age) * 2),
        );
      }
      const mote = polar(pass, q, a, age * 0.72, length * 0.83 + 0.69 * age);
      const s = 0.04 + noise(id, 6) * 0.114;
      if (i % 2 === 0)
        pass.put(
          gleam,
          pass.billboard(...mote, s, s * 1.61),
          0xbeffff,
          power * (0.5 + 0.49 * sin(i + t * 13)),
        );
      else
        pass.put(
          shard,
          pass.pose(...mote, a, age * 4.39, -0.17, s * 0.38, s * 1.31, s * 0.38),
          0x9deaff,
          power,
          'particle',
        );
      const mist = polar(pass, q, a, 0.29 * age, 0.29 + 0.31 * age);
      puff(pass, mist, 0.92 + 0.71 * age, 0xb7eaff, power * 0.54, 0.41 + 0.48 * age);
    }
  }
  if (!field && detail) pass.light(p, 0x4abffa, r * 1.27, power * 1.03);
}

function fork(pass: CombatBudget, f: Effect, k: number) {
  if (!f.to) return;
  const a = pass.point(f.x, f.y, f.z),
    b = pass.point(f.to.x, f.to.y, f.to.z);
  const power = pass.strength * ease((1 - k) * 2);
  lightning(pass, a, b, f.id, k, 0.035, 0x8361ff, power, true, 1.08 + noise(f.id, 7) * 0.87);
  if (!pass.crowded || pass.level === 2 || f.owner === pass.me) flare(pass, b, 0xba81ff, k, 1.14, power);
  if (pass.detailed) {
    const tip = polar(pass, b, f.id * 2.4, 0.39, 0.81);
    lightning(pass, b, tip, f.id + 7, k, 0.019, 0x976aff, power * 0.84, false);
  }
}

function sun(pass: CombatBudget, f: Effect, k: number, anchor?: Anchor) {
  if (!f.to) return;
  const dx = f.to.x - f.x,
    dz = f.to.z - f.z;
  const length = Math.sqrt(dx * dx + dz * dz);
  if (length < 0.02) return;
  const yaw = atan2(dx, dz),
    x = dx / length,
    z = dz / length;
  const t = pass.quiet ? 0.43 : k;
  const strength = pass.strength * ease((1 - k) * 2.77);
  const width = 0.21 * (0.58 + 0.42 * ease((1 - k) * 2.1));
  const p = pass.point(f.x, f.y, f.z),
    end = pass.point(f.to.x, f.to.y, f.to.z);
  const focus = polar(pass, p, yaw, min(length * 0.58, 3.64), 1.49);
  const lens = polar(pass, p, yaw, min(length * 0.42, 1.98), 1.21 + 0.19 * sin(t * PI));
  const hand = castOrigin(anchor) ?? p;
  tracer(pass, pass.lens, hand, lens, 0.089, 0xffac29, strength, true);
  tracer(pass, pass.lens, lens, focus, 0.137, 0xffde53, strength, true);
  tracer(pass, pass.lens, focus, end, width, 0xff9a18, strength, true);
  pass.put(prism, pass.pose(...lens, yaw + t * 3.1, -0.17, 0.16, 0.21, 0.44, 0.21), 0xffedb5, strength);
  const r = 0.46 + 0.14 * sin(t * PI);
  const sides = pass.detailed ? 6 : 3;
  for (let i = 0; i < sides; i++) {
    const a = (i * TAU) / sides + t * 2.4;
    const q = pass.point(lens[0] + z * cos(a) * r, lens[1] + sin(a) * r * 0.86, lens[2] - x * cos(a) * r);
    pass.put(prism, pass.pose(...q, yaw, 0.25, a - PI / 2, 0.112, 0.285, 0.112), 0xfff6d5, strength);
    if (i % 2 === 0) {
      tracer(pass, pass.lens, q, focus, 0.042, i === 0 ? 0xff6627 : 0xffdf62, strength * 0.93, true);
      if (pass.detailed) tracer(pass, pass.lens, lens, q, 0.036, 0xffb332, strength * 0.79, true);
    }
  }
  const accent = !pass.crowded || pass.level === 2 || f.owner === pass.me;
  if (accent) glow(pass, lens, 1.28, 0xff8518, strength);
  pass.put(gleam, pass.billboard(...lens, 1.1, 0.46), 0xffeb9c, strength * 0.66);
  if (accent) {
    glow(pass, focus, 0.69, 0xffaf26, strength);
    pass.light(focus, 0xffb127, 3.54, 1.49 * strength);
    flare(pass, end, 0xff9836, k, 1.72, strength);
  }
  const range = f.width;
  if (range && range > 0) {
    const count = pass.crowded || pass.level === 0 ? 6 : 12;
    for (let side = -1; side <= 1; side += 2)
      for (let i = 0; i < count; i++) {
        const q = polar(pass, p, yaw, ((i + 0.5) * (length + 2)) / count - 1);
        q[0] += side * z * range;
        q[2] -= side * x * range;
        const floor = surfaceHeight(pass.lens.layout, pass.map, q[0], q[2], q[1]);
        if (!Number.isFinite(floor) || abs(floor - p[1]) > 2.2) continue;
        q[1] = floor;
        rangeStroke(
          pass,
          q,
          yaw + PI / 2,
          min(0.63, (length + 2) / (6 * count)),
          0.064,
          0xffc539,
          strength * 0.24,
        );
      }
  }
  if (!pass.detailed) return;
  for (let i = 0; i < 17; i++) {
    const v = (i * 0.617 + t * 0.89) % 1;
    const q = polar(pass, p, yaw, length * v);
    q[1] += 0.31 * sin(i + t * 4.43) + 1.49 * (1 - v);
    q[0] += 0.44 * z * cos(i + t * 4.1);
    q[2] -= 0.44 * x * cos(i + t * 4.1);
    pass.put(
      spark,
      pass.pose(...q, yaw, PI / 2, 0, 0.026, 0.37 + noise(f.id, i) * 0.71, 0.026),
      0xffed87,
      strength,
    );
  }
}

function gravity(pass: CombatBudget, f: Effect, k: number) {
  const t = pass.quiet ? 0.52 : k;
  const collapse = ease((1 - t) * 4.41);
  const r = min(f.radius, 6.9) * (0.41 + 0.59 * collapse);
  const power = pass.strength * ease((1 - k) * 6.13);
  const center = pass.point(f.x, f.y, f.z);
  const core = pass.point(f.x, f.y + 1.32 + collapse * 1.86, f.z);
  const size = (0.31 + 0.64 * out(t * 5.1)) * collapse;
  const spin = t * 5.43 + 2.13 * (1 - collapse);
  pass.put(voidHeart, pass.pose(...core, spin, 0.44, 0, size), 0xb068ff, power);
  boundary(pass, center, f.radius, 0xc189ff, power * 0.34);
  // A tilted accretion disc, intersected by three separate inflowing bands.
  for (let i = 0; i < 3; i++) {
    const a = (i * TAU) / 3 + spin;
    pass.put(
      eddy,
      pass.pose(core[0], core[1] - 0.29, core[2], a, 0.13, 0.19, 1.68 * size, 0.65 * size, 1.68 * size),
      0xffabff,
      power,
    );
    pass.put(
      eddy,
      pass.pose(f.x, f.y + 0.34, f.z, a + 0.53, 0.038, -0.049, r * 0.83, 3.01 * collapse, r * 0.83),
      i === 1 ? 0x6a89ff : 0xc579ff,
      power,
    );
  }
  if (!pass.quiet && k > 0.79) flare(pass, core, 0xd18aff, (k - 0.79) * 2.16, 1.53, power);
  pass.light(core, 0xb164ff, 4.21, power * 1.54);
  const n = pass.detailed ? 29 : 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + spin * 1.6;
    const age = (i * 0.617 + t * 1.63) % 1;
    const u = 1 - age * age;
    const d = u * (0.33 + noise(f.id, i) * 0.56) * r;
    const q = polar(pass, core, a, d, (0.57 * sin(a * 1.81) - 1.21) * u);
    const s = (0.071 + 0.19 * noise(f.id, i + 4)) * ease(age * 7) * ease((1 - age) * 8);
    if (i % 3 === 0) pass.put(arcaneRune, pass.pose(...q, a, t * 4, 0, s * 2.6), 0xf293ff, power);
    else pass.put(rubble, pass.pose(...q, a, t * 7.9, i + t * 11.37, s, s * 1.49, s), 0xbda2f2, power);
  }
}

function meteor(pass: CombatBudget, f: Effect) {
  // The mark and the first tick of impact overlap by one simulation tick.
  // Never extrapolate an explosion when the delayed action was cancelled.
  const elapsed = pass.tick - f.start;
  const delay = max(1, f.end - f.start);
  if (elapsed >= delay) return;
  const k = elapsed / delay;
  const t = pass.quiet ? 0.88 : k;
  const y = f.y + 18 * (1 - t) * (1 + 0.36 * t);
  const p = pass.point(f.x, y, f.z);
  const r = 1.28 + 0.34 * t;
  const power = pass.strength;
  const projection = pass.lens.project(...p);
  if (!projection.visible && y - f.y > 8) {
    glacier(pass, f, k, true);
    return;
  }
  pass.put(
    pass.quiet ? coal : fallingStar,
    pass.pose(...p, t * 4.3, t * 3.17, 0.47, r, r * 1.12, r),
    0xffffff,
    power,
    'body',
  );
  const n = pass.detailed ? 8 : 4;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + t * 1.8;
    const q = polar(pass, p, a, r * 0.64, 0.37);
    pass.put(
      flame,
      pass.pose(...q, a, 0.062, 0, r * 0.58, 3.37 + noise(f.id, i) * 3.29, r * 0.47),
      0xffe6ce,
      power * 0.88,
    );
    if (pass.detailed) {
      const ember = polar(pass, p, a, 1.87, 1.31 + noise(f.id, i + 3) * 3.91);
      pass.put(spark, pass.pose(...ember, 0, 0, 0, 0.081, 1.8, 0.081), 0xffb145, power * 0.89);
    }
  }
  glow(pass, p, r * 1.47, 0xff7225, power * 0.72);
  pass.light(p, 0xff8627, 5.63, power * 2.17);
  glacier(pass, f, k, true);
}

export function arcanist(pass: CombatBudget, f: Effect, k: number, anchor?: Anchor) {
  if (f.kind === 'summon') return release(pass, f, anchor, k);
  switch (f.ultimate ?? f.ability) {
    case AbilityId.Hoarfrost:
      return glacier(pass, f, k, false);
    case AbilityId.ForkedSpark:
      if (f.kind === 'bolt') return fork(pass, f, k);
      // A missed cast discharges into the ground. No fictional chain hits.
      if (f.kind === 'shock') {
        const p = pass.point(f.x, f.y + 0.13, f.z);
        boundary(pass, p, f.radius, 0xb47cff, 0.27 * pass.strength * ease((1 - k) * 3));
        infuse(pass, 'lightning', p, f.id, k, min(3, f.radius), pass.strength, 5);
      }
      break;
    case AbilityId.SunPrism:
      return sun(pass, f, k, anchor);
    case AbilityId.Singularity:
      if (f.kind === 'pull') gravity(pass, f, k);
      break;
    case AbilityId.FallingStar:
      if (f.kind === 'mark') meteor(pass, f);
      if (f.kind === 'explosion') detonate(pass, f, k);
      break;
  }
}
