import { AbilityId, WeaponId } from '../../../../packages/content/ids';
import type { Effect } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { ease, glow, noise, out, polar, puff } from './combat-motion';
import {
  arcaneRune,
  bubbles,
  coal,
  droplet,
  eddy,
  flame,
  gleam,
  plume,
  prism,
  ray,
  rubble,
  shard,
  shortArc,
  sliver,
  splash,
  spark,
  vapour,
} from './combat-shapes';
import { element, flare, infuse, lightning, palette, type Motif } from './elemental';
import { boundary, contactAt, cracks, displace, residue, surfaceHeight } from './surface-response';
import { type V, PI, TAU, sin, cos, blend, atan2, min, max } from './sculpt';

function motif(f: Effect): Motif {
  if (f.cueKind === 'gas' || f.cueKind === 'corrosion' || f.cueKind === 'viral') return 'poison';
  if (f.cueKind === 'magnetic' || f.cueKind === 'plasma' || f.cueKind === 'interrupted') return 'lightning';
  if (f.cueKind === 'blast' || f.ultimate === AbilityId.FallingStar) return 'fire';
  if (f.cueKind === 'shatter') return 'ice';
  return element(
    f.element,
    f.weapon === WeaponId.Wand || f.weapon === WeaponId.Staff ? 'arcane' : 'physical',
  );
}

function eject(
  pass: CombatBudget,
  f: Effect,
  p: V,
  k: number,
  r: number,
  heading: number | undefined,
  full: boolean,
  alpha: number,
) {
  const star = f.ultimate === AbilityId.FallingStar;
  const crossbow = f.weapon === WeaponId.Crossbow,
    grenade = f.weapon === WeaponId.GrenadeLauncher,
    slug = f.weapon === WeaponId.Shotgun;
  const n = full ? (pass.level === 0 ? 6 : star ? (pass.level === 2 ? 26 : 13) : grenade ? 16 : 15) : 4;
  const dx = heading == null ? 0 : sin(heading),
    dz = heading == null ? 0 : cos(heading);
  const bias = slug || crossbow ? 0.69 : grenade ? 0.09 : 0.23;
  const color = palette[motif(f)];
  for (let i = 0; i < n; i++) {
    const id = f.id * 31 + i;
    const t = k / (0.58 + noise(id, 1) * 0.42);
    if (t >= 1) continue;
    const a = 2.399 * i + noise(f.id, 1) * TAU;
    const d = (0.38 + noise(id, 2) * 0.61) * r * (f.weapon === WeaponId.RocketLauncher ? 1.18 : 1);
    const x = (sin(a) * (1 - bias * 0.68) + dx * bias) * d;
    const z = (cos(a) * (1 - bias * 0.68) + dz * bias) * d;
    const h = (0.29 + 0.69 * noise(id, 3)) * r * (slug ? 0.42 : 0.84);
    const u = t * (1.88 - 0.88 * t);
    const v = p[1] + h * t * (1.89 - 2.1 * t);
    const q = pass.point(p[0] + x * u, v, p[2] + z * u);
    if (v < surfaceHeight(pass.lens.layout, pass.map, q[0], q[2], p[1])) continue;
    const heat = alpha * ease((1 - t) * 3.1);
    const size = r * (0.013 + 0.038 * noise(id, 4)) * ease((1 - t) * 3);
    fragmentTrail(pass, f, i, p, q, x, z, h, t, a, size, color, heat, full);
  }
}

function fragmentTrail(
  pass: CombatBudget,
  f: Effect,
  i: number,
  p: V,
  q: V,
  x: number,
  z: number,
  h: number,
  t: number,
  a: number,
  size: number,
  color: number,
  heat: number,
  full: boolean,
) {
  const star = f.ultimate === AbilityId.FallingStar;
  const crossbow = f.weapon === WeaponId.Crossbow;
  const grenade = f.weapon === WeaponId.GrenadeLauncher;
  const ice = star && i % 3 === 0;
  const rock = (star && i % 3 === 1) || (f.weapon === WeaponId.RocketLauncher && i % 4 === 2);
  const solid = ice || rock || crossbow || (grenade && i % 2 === 0);
  if (solid) blastFragment(pass, q, i, a, t, size, heat, ice, rock, crossbow);
  const before = max(0, t - (solid ? 0.078 : 0.143)),
    tail = before * (1.88 - 0.88 * before);
  const prev = pass.point(p[0] + x * tail, p[1] + h * before * (1.89 - 2.1 * before), p[2] + z * tail);
  if (!solid || rock || ice)
    pass.put(
      spark,
      pass.between(prev, q, size * (rock ? 0.58 : 0.28)),
      ice ? 0x98faff : i % 2 ? color : 0xffe6a3,
      heat,
    );
  if (full && i % 4 === 0) glow(pass, q, size * 2.9, ice ? 0x84f8ff : color, heat * 0.67);
}

function blastFragment(
  pass: CombatBudget,
  q: V,
  i: number,
  a: number,
  t: number,
  size: number,
  heat: number,
  ice: boolean,
  rock: boolean,
  crossbow: boolean,
) {
  const shape = ice ? shard : rock ? coal : sliver;
  const length = ice ? 3.5 : crossbow ? 3.27 : 1.04;
  const w = crossbow ? size * 0.52 : rock ? size * 1.17 : size;
  pass.put(
    shape,
    pass.pose(...q, a + t * 8.46, t * 7.9, i + t * 9.3, w, size * length, w),
    ice ? 0x9aefff : rock ? 0xffffff : crossbow ? 0xe7a364 : 0x9e99a5,
    heat,
    'debris',
  );
}

function flameCount(pass: CombatBudget, full: boolean, star: boolean, grenade: boolean) {
  if (!full || pass.level === 0) return 3;
  if (pass.level === 1) return 5;
  return star ? 10 : grenade ? 6 : 7;
}

function fireball(pass: CombatBudget, f: Effect, p: V, k: number, r: number, alpha: number, full: boolean) {
  const star = f.ultimate === AbilityId.FallingStar;
  const grenade = f.weapon === WeaponId.GrenadeLauncher;
  const impact = out((k + 0.026) * 4.8);
  const heat = ease((0.79 - k) * 2);
  const n = flameCount(pass, full, star, grenade);
  const rotate = noise(f.id, 0) * TAU;
  const radius = r * (star ? 1 : grenade ? 0.68 : 0.79);
  for (let i = 0; i < n; i++) {
    const angle = i * 2.399 + rotate;
    const high = i % 4 === 0;
    const size = radius * (0.68 + noise(f.id, i + 4) * 0.32);
    const d = (high ? 0.105 : 0.34) * size * impact;
    const pos = polar(pass, p, angle, d, (0.32 * k * k + 0.066 * sin(angle * 2.23 + k * 6) * k) * size);
    const h = size * (high ? 0.91 : 0.72) * impact * (0.26 + 0.74 * heat) * (1 - 0.43 * k);
    const w = size * (high ? 0.188 : 0.139) * impact * (0.63 + 0.37 * heat);
    const pitch = (high ? 0.36 : 1.19) * (1 - 0.64 * k);
    if (heat > 0)
      pass.put(
        flame,
        pass.pose(...pos, angle + sin(angle + k * 7) * 0.29, pitch, 0, w, h, w),
        i % 3 === 1 ? 0xffbe88 : 0xfff3e5,
        alpha * heat * (i ? 0.68 : 0.83),
      );
    if (i === 0 || (full && pass.level && i % 2 === 1)) {
      const wind = angle + 0.51;
      const smoke = polar(pass, p, wind, (d + size * 0.13) * impact, (0.13 + 0.71 * k) * size);
      const volume = size * (0.21 + 0.21 * k) * impact;
      pass.put(
        plume,
        pass.pose(...smoke, wind + k * 2.1, 0.12, k - 0.3, volume, volume * (0.86 + 0.36 * k), volume),
        blend(0xffce97, 0x776a78, ease((k - 0.33) * 2.87)),
        alpha * ease((1 - k) * 1.58) * 0.84,
      );
      if (full && pass.level && k > 0.16)
        puff(
          pass,
          smoke,
          volume * 1.82,
          i % 4 ? 0x52414a : 0x897068,
          alpha * ease(k * 5) * ease((1 - k) * 2) * 0.74,
        );
    }
  }
  if (full && pass.level > 0) glow(pass, p, r * (0.26 + 0.23 * impact), 0xff6214, alpha * heat * 0.52);
}

// Viscous jets tear into suspended bubbles. The lower vapour follows
// the same outward trajectories as the fragments of the canister.
function chemicalBurst(
  pass: CombatBudget,
  f: Effect,
  p: V,
  t: number,
  r: number,
  alpha: number,
  full: boolean,
) {
  const sweep = out(t * 2.7),
    rupture = ease((t - 0.09) * 2.3);
  const count = full && pass.level ? 8 : 4;
  for (let i = 0; i < count; i++) {
    const a = 2.399 * i + noise(f.id, 9) * TAU;
    const size = r * (0.63 + 0.36 * noise(f.id, i));
    const reach = 0.67 * size * sweep;
    const arc = size * (0.39 + 0.37 * noise(f.id, i + 21)) * t * (2.63 - 2.96 * t);
    const q = polar(pass, p, a, reach, arc);
    const width = size * (0.022 + 0.051 * sin(PI * t)) * (0.71 + 0.61 * noise(f.id, i + 13));
    const tint = i % 2 ? 0xcaff61 : 0x72d45b;
    pass.put(
      droplet,
      pass.pose(...q, a, t * 2.4, 0, width, width * (1.37 - 0.41 * rupture), width),
      tint,
      alpha,
    );
    if (rupture < 1 && sweep > 0) {
      const base = polar(pass, p, a, reach * (0.09 + 0.55 * rupture), arc * 0.04);
      pass.put(
        splash,
        pass.between(base, q, width * 1.42 * (1 - 0.63 * rupture)),
        tint,
        alpha * (1 - rupture),
      );
    }
    if (full && pass.level) {
      const satellite = polar(pass, q, a + 0.81, size * 0.16 * sweep, size * (0.16 - 0.29 * t) * sweep);
      pass.put(droplet, pass.pose(...satellite, a, 0, 0, width * 0.41), 0xefff85, alpha * sweep);
    }
    if (full && i % 2 === 0) {
      const haze = polar(pass, p, a, reach * 0.69, 0.034 + size * t * 0.29);
      puff(pass, haze, size * (0.21 + 0.34 * t), 0xb4e666, alpha * sweep * 0.64);
      glow(pass, q, width * 1.87, tint, alpha * 0.62);
    }
  }
}

function simpleBlast(
  pass: CombatBudget,
  f: Effect,
  p: V,
  type: Motif,
  age: number,
  r: number,
  alpha: number,
  repeated: boolean,
  secondary: boolean,
) {
  const color = palette[type];
  if (repeated && f.cueKind === 'ignited') {
    // Every pocket ignites at its own position. Share the heavy fireball,
    // ground fragments and light across the chain.
    const size = min(f.radius, 4.7) * (0.25 + 0.75 * out(age * 5));
    const radius = size * 0.109 * (1 - 0.45 * age);
    boundary(pass, p, f.radius, color, alpha * 0.21);
    pass.put(
      flame,
      pass.pose(...p, noise(f.id, 0) * TAU, 0.28 * (1 - age), 0, radius, size * (0.62 - 0.18 * age), radius),
      0xffd185,
      alpha,
    );
    return true;
  }
  if (repeated) {
    // One small directional accent at every impact. The original columns,
    // warning information and area marker still come from the snapshot.
    infuse(pass, type, p, f.id, age, r * 0.36, alpha, pass.density ? 1 : 2);
    glow(pass, p, 0.44 + 0.29 * r, color, alpha * ease((1 - age) * 2) * 0.41);
    return true;
  }
  if (!secondary && f.radius > 1.3) boundary(pass, p, f.radius, color, alpha * 0.28);
  if (
    secondary &&
    (pass.crowded || pass.density > 1 || pass.level === 0 || pass.stats.screen > pass.limit.screen * 0.62)
  ) {
    infuse(pass, type, p, f.id, age, r * 0.58, alpha, 1);
    return true;
  }
  return false;
}

function magicBurst(
  pass: CombatBudget,
  f: Effect,
  p: V,
  age: number,
  r: number,
  alpha: number,
  full: boolean,
) {
  // Staff orbs open like a six-point star. The wand folds back into the
  // target with a final discharge rather than expanding into a fireball.
  const wand = f.weapon === WeaponId.Wand;
  const t = wand ? 1 - ease(age * 1.22) : out(age * 2.1);
  const n = full ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n + age * (wand ? 3.7 : 1.14);
    const q = polar(pass, p, a, (0.16 + 0.69 * t) * r, (0.18 + 0.23 * t) * r);
    pass.put(arcaneRune, pass.pose(...q, a, 0.2, 0, r * 0.139), wand ? 0xcf91ff : 0x92eaff, alpha);
    if (wand) lightning(pass, p, q, f.id * 6 + i, age, 0.019, 0xc28bff, alpha, false);
    else pass.put(ray, pass.between(p, q, 0.029), 0x6adbff, alpha * 0.86);
  }
  glow(pass, p, r * 0.73, wand ? 0xe69dff : 0x64ceff, alpha);
}

function blastBody(
  pass: CombatBudget,
  f: Effect,
  p: V,
  type: Motif,
  age: number,
  r: number,
  alpha: number,
  full: boolean,
  magic: boolean,
) {
  const star = f.ultimate === AbilityId.FallingStar;
  if (magic) magicBurst(pass, f, p, age, r, alpha, full);
  if (type === 'fire' && !magic) fireball(pass, f, p, age, r, alpha, full);
  else if (type === 'poison' && f.weapon === WeaponId.GrenadeLauncher)
    chemicalBurst(pass, f, p, age, r, alpha, full);
  else infuse(pass, type, p, f.id, age, r, alpha, full ? 8 : 3);
  if (star && !pass.quiet) {
    // A low second fan of frozen glass breaks away from the rising lava.
    infuse(pass, 'ice', p, f.id, age, r * 0.67, alpha * 0.73, full && pass.level ? 7 : 3);
    if (full) pass.light(p, 0xff682f, r * 1.47, 2.7 * alpha * (1 - age));
  }
}

function blastSurface(
  pass: CombatBudget,
  f: Effect,
  p: V,
  type: Motif,
  ground: number,
  age: number,
  r: number,
  alpha: number,
  full: boolean,
  magic: boolean,
) {
  const star = f.ultimate === AbilityId.FallingStar;
  const color = palette[type];
  const heading = f.heading == null ? undefined : (f.heading * TAU) / 256;
  if (!pass.quiet && !magic) eject(pass, f, p, age, r, heading, full, alpha);
  // A midair explosion may reach a nearby floor. The body stays on the
  // replicated impact point. Only the displacement is projected below it.
  const hit = contactAt(pass, f.x, f.y - ground < min(1.7, r * 0.47) ? ground : f.y, f.z);
  if (!hit.supported) return;
  if (type === 'fire') residue(pass, hit, f, r);
  if (full || pass.density === 0) displace(pass, hit, f.id, age, r, heading);
  if (hit.type === 'stone' || star || hit.type === 'snow') {
    const n = full && pass.level ? (pass.level === 2 ? 9 : 6) : 4;
    for (let i = 0; i < n; i++)
      cracks(
        pass,
        hit,
        noise(f.id, 2) * TAU + i * 2.399,
        r * (0.39 + 0.49 * noise(f.id, i)) * out((age + 0.06) * 3.13),
        color,
        alpha * 0.74,
      );
  }
}

/** A chain can apply a status to most of a wave on the same tick. One
 * animated body per affected enemy keeps the hit visible even with particles
 * off. Leave the flash, light and wider debris fan to the originating blast. */
function chainHit(pass: CombatBudget, f: Effect, k: number) {
  const age = pass.quiet ? 0.31 : k;
  const a = pass.strength * ease((1 - k) * 2.8);
  const x = f.x,
    z = f.z,
    y = f.y + 0.08;
  const size = min(f.radius * 0.18, 0.45) * (0.6 + 0.4 * sin(PI * age));
  const spin = noise(f.id, 0) * TAU;
  const type = motif(f);
  if (type === 'poison') {
    const drip = f.cueKind === 'corrosion';
    const width = size * (drip ? 0.18 : 0.27);
    const lift = drip ? 0.21 - 0.36 * age * age : 0.54 * age;
    pass.put(
      droplet,
      pass.pose(x, y + lift, z, spin, drip ? PI : 0, 0, width, width * (drip ? 2.16 : 1.04), width),
      palette.poison,
      a,
      'body',
    );
  } else if (type === 'lightning') {
    const broken = f.cueKind === 'guardBroken';
    const width = size * (broken ? 0.147 : 0.042);
    pass.put(
      broken ? prism : shortArc,
      pass.pose(x, y, z, spin, 0.65 + age, 0, width, size * 1.46, width),
      broken ? 0xffdca1 : palette.lightning,
      a,
    );
  } else if (type === 'fire') {
    pass.put(
      flame,
      pass.pose(x, y, z, spin, 0.37 * (1 - age), 0, size * 0.47, size * 1.53, size * 0.47),
      palette.fire,
      a,
    );
  } else {
    infuse(pass, type, pass.point(x, y, z), f.id, age, size, a, 1);
  }
}

// The simulation tests gas ignition in XZ. Follow the actual deck at the
// perimeter even when the enemy that created this pocket was airborne.
export function gasCloud(pass: CombatBudget, f: Effect, k: number) {
  const r = f.radius;
  if (pass.visibleDepth(f.x, f.y, f.z, r) <= -r) return;
  const y = surfaceHeight(pass.lens.layout, pass.map, f.x, f.z, f.y);
  const center = pass.point(f.x, f.tower != null || !Number.isFinite(y) ? f.y : y, f.z);
  const alpha = min(0.82, pass.strength * 2.15) * ease((1 - k) * 7);
  const compact = pass.crowded || !pass.level || pass.density > 0;
  const phase = pass.quiet ? 0.31 : (pass.tick - f.start) / 41;
  const growth = pass.quiet ? 1 : out(k * 9);
  // Poison Vent uses the tower’s 3D range instead of an ignition zone.
  boundary(pass, center, r, palette.poison, alpha * 0.39, 0, TAU, f.tower != null);
  const n = compact ? 1 : pass.level === 1 ? 3 : 5;
  const size = min(3.8, r);
  const yaw = atan2(pass.lens.forward[0], pass.lens.forward[2]);
  for (let i = 0; i < n; i++) {
    const t = 0.5 - 0.5 * cos(TAU * (phase + noise(f.id, i)));
    const angle = i * 2.399 + noise(f.id, 7) * TAU + t * 0.32;
    const q = i === 0 ? center : polar(pass, center, angle, r * growth * (0.39 + 0.31 * noise(f.id, i + 11)));
    if (i > 0) {
      q[1] = surfaceHeight(pass.lens.layout, pass.map, q[0], q[2], center[1]);
      if (!Number.isFinite(q[1]) || Math.abs(q[1] - center[1]) > r) continue;
    }
    const width = size * (0.043 + 0.015 * sin(PI * t));
    if (i === 0) {
      // Keep the stem anchored to the ground. Only a few bubbles rise
      // clear of a Brute, so the vapour does not cover the front row.
      const lift = size * (0.21 + 0.53 * growth + 0.12 * t);
      pass.put(bubbles, pass.pose(q[0], q[1] + lift, q[2], yaw, 0, t * 0.36, width), 0xeeff83, alpha);
    } else {
      const h = size * (0.12 + 0.29 * t);
      pass.put(
        droplet,
        pass.pose(q[0], q[1] + h, q[2], angle, 0.16, 0, width, width * (1.68 - 0.62 * t), width),
        palette.poison,
        alpha * (0.43 + 0.5 * sin(PI * t)),
      );
    }
    if (pass.density > 1) continue;
    const volume = size * (0.22 + 0.21 * growth) * (0.85 + 0.15 * sin(PI * t));
    pass.put(
      vapour,
      pass.billboard(q[0], q[1] + 0.44 + 0.41 * t, q[2], volume, volume * 0.82),
      0xa3ef3d,
      alpha * 0.87,
    );
  }
}

/** A hit can arrive mid-animation or on a new viewer. No client timer,
 * predicted detonation or unbounded emitter survives the authoritative end. */
export function detonate(pass: CombatBudget, f: Effect, k: number) {
  if (pass.crowded && f.kind === 'shock') return chainHit(pass, f, k);
  const star = f.ultimate === AbilityId.FallingStar;
  const reaction = f.kind === 'shock' || f.cueKind === 'shatter' || f.cueKind === 'interrupted';
  const secondary = reaction || pass.density >= 2;
  const repeated = pass.repeated(f);
  const full = !secondary && !repeated && pass.blast();
  const magic = f.weapon === WeaponId.Staff || f.weapon === WeaponId.Wand;
  const type = motif(f),
    color = palette[type];
  const r =
    min(star ? 5.4 : 4.7, max(0.35, f.radius)) *
    (secondary ? 0.36 : magic ? 0.69 : pass.level === 0 ? 0.72 : 1);
  const scene = pass.lens.layout;
  // Reactions are already anchored at the enemy's centre. They leave no
  // ground mark and can arrive by the hundred during an elemental chain.
  const ground = reaction ? -Infinity : surfaceHeight(scene, pass.map, f.x, f.z, f.y);
  const p = pass.point(f.x, max(ground + 0.038, f.y) + (secondary ? 0.24 : 0.015), f.z);
  const alpha = pass.strength * (secondary ? 0.69 : 1) * ease((1 - k) * 3.72);
  const age = pass.quiet ? 0.33 : k;

  if (simpleBlast(pass, f, p, type, age, r, alpha, repeated, secondary)) return;
  flare(pass, p, color, k * 1.79, full ? r * 0.45 : r * 0.27, alpha);
  blastBody(pass, f, p, type, age, r, alpha, full, magic);
  if (secondary) {
    if (f.cueKind === 'blast' || f.cueKind === 'magnetic') infuse(pass, 'ice', p, f.id, age, r, alpha, 2);
    if (f.cueKind === 'plasma') infuse(pass, 'fire', p, f.id, age, r, alpha, 2);
    return;
  }
  blastSurface(pass, f, p, type, ground, age, r, alpha, full, magic);
}

/** The tower model already opens, fires and closes at its confirmed tick.
 * Add a small elemental kick at its base. Placement range and enemy warnings
 * are separate, so these accents need no radius mesh or terrain query. */
export function towerPulse(pass: CombatBudget, f: Effect, k: number) {
  const y = f.y + 0.35;
  const depth = pass.visibleDepth(f.x, y, f.z, 1.9);
  if (depth <= -1.9) return;
  const type = element(f.element);
  const size = min(1.48, max(0.52, f.radius * 0.6));
  const p = pass.point(f.x, y, f.z);
  const sparse = pass.crowded || !pass.level || depth > 24;
  if (sparse || pass.quiet) {
    const age = pass.quiet ? 0.37 : k;
    const radius = size * (0.18 + 0.24 * sin(age * PI));
    pass.put(gleam, pass.billboard(...p, radius, radius * 1.6), palette[type], (1 - k) * 0.98, 'body');
  }
  if (!pass.quiet) infuse(pass, type, p, f.id, k, size, 0.89, sparse ? 1 : 5);
}

function slam(pass: CombatBudget, f: Effect, k: number) {
  if (!f.to) return;
  const hammer = f.weapon === WeaponId.Hammer;
  const r = f.radius;
  const yaw = atan2(f.to.x - f.x, f.to.z - f.z);
  const hit = contactAt(pass, f.x, f.y - 1, f.z);
  const center = hit.point;
  const power = pass.strength * ease((1 - k) * 2.87);
  const t = pass.quiet ? 0.67 : out(k + 0.04);
  const c = f.element ? palette[element(f.element)] : hammer ? 0xffb345 : 0xffdb73;
  const arc = hammer ? 0.92 : TAU;
  boundary(pass, center, r, c, power * 0.36, yaw, arc, false);
  const n = pass.detailed ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const a = yaw + arc * ((i + 0.5) / n - 0.5);
    const d = r * t * (0.81 + 0.16 * noise(f.id, i));
    const q = polar(pass, center, a, d);
    const floor = surfaceHeight(pass.lens.layout, pass.map, q[0], q[2], center[1]);
    if (!Number.isFinite(floor) || Math.abs(floor - center[1]) > 2.7) continue;
    q[1] = floor;
    const size = power * (0.12 + 0.29 * noise(f.id, i + 4));
    pass.put(rubble, pass.pose(...q, a, 0.45, 0, size, size * (hammer ? 2.54 : 1.58), size), 0xbf9d81, power);
    cracks(pass, hit, a, d, c, power);
    if (pass.detailed) puff(pass, q, size * 2.11, 0xd7b690, power * 0.54);
  }
  if (f.element) infuse(pass, element(f.element), center, f.id, k, min(r, 3), power, 4);
}

/** Trajectory / parry feedback for non-explosive secondary weapon actions. */
export function weaponAction(pass: CombatBudget, f: Effect, k: number) {
  if (f.kind === 'shock') return slam(pass, f, k);
  const a = pass.point(f.x, f.y, f.z);
  const t = pass.quiet ? 0.46 : k;
  const alpha = pass.strength * ease((1 - k) * 3.4);
  if (f.kind === 'dash' && f.to) {
    const b = pass.point(f.to.x, f.to.y + 1, f.to.z);
    const yaw = atan2(b[0] - a[0], b[2] - a[2]);
    for (let i = -1; i <= 1; i++) {
      const start = polar(pass, a, yaw + PI / 2, i * 0.34, i * 0.27);
      const end = polar(pass, b, yaw + PI / 2, -i * 0.27, -i * 0.36);
      pass.put(spark, pass.between(start, end, i ? 0.039 : 0.063), i ? 0xe3adff : 0x854ac8, alpha);
    }
    pass.put(eddy, pass.pose(...b, yaw + t * 3.1, 1.31, 0, 1.31), 0xd173ff, alpha);
  } else if (f.kind === 'shield') {
    const yaw = f.heading == null ? 0 : (f.heading * TAU) / 256;
    for (let i = -2; i <= 2; i++) {
      const q = polar(pass, a, yaw + i * 0.339, 0.64 + out(t) * 0.24);
      pass.put(
        prism,
        pass.pose(...q, yaw + i * 0.32, 0, -0.05 * i, 0.124, 0.54 - 0.096 * Math.abs(i), 0.081),
        0xffeac4,
        alpha,
      );
    }
  } else if (f.kind === 'mark') {
    boundary(pass, a, f.radius, 0xffc167, alpha * 0.42);
    for (let i = 0; i < 8; i++) {
      const q = polar(pass, a, (i * PI) / 4, 2, 0.48 + (1 - t) ** 2 * 4);
      pass.put(spark, pass.pose(...q, 0, PI, 0, 0.049, 0.73, 0.049), 0xffce81, alpha);
      if (pass.detailed) pass.put(droplet, pass.pose(...q, 0, 0, 0, 0.062, 0.128, 0.062), 0xeab976, alpha);
    }
  }
}
