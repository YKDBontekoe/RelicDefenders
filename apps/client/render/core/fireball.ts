import type { Effect } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { blazeTint, ease, glow, noise, out, plane, polar } from './combat-motion';
import { blastwave, blaze, rubble, sliver, spark } from './combat-shapes';
import { palette, type Motif } from './elemental';
import { contactAt, surfaceHeight } from './surface-response';
import { type V, TAU, abs, cos, max, min, sin } from './sculpt';

// Rows of blazeTone in shaders.ts.
const tones: Partial<Record<Motif, number>> = { ice: 1, lightning: 2, poison: 3, arcane: 4 };
const dust = 5,
  powder = 6;
const toneOf = (motif: Motif) => tones[motif] ?? 0;

function cloud(pass: CombatBudget, p: V, r: number, age: number, seed: number, tone: number, alpha: number) {
  if (alpha > 0.01 && r > 0.02)
    pass.put(blaze, pass.billboard(...p, r), blazeTint(age, seed, tone), min(0.999, alpha));
}

function cloudCount(pass: CombatBudget, full: boolean) {
  if (!full || pass.level === 0) return 3;
  return pass.level === 2 ? 9 : 6;
}

/** Overlapping lobes burst outward, roll upward and cool to smoke. A lobe is
 * a pure function of the event and its age, so a late joiner sees the same one. */
export function fireball(
  pass: CombatBudget,
  f: Effect,
  p: V,
  motif: Motif,
  age: number,
  r: number,
  alpha: number,
  full: boolean,
) {
  const tone = toneOf(motif);
  const n = cloudCount(pass, full);
  const grow = 0.34 + 0.66 * out(age * 3.4);
  const spin = noise(f.id, 40) * TAU;
  const opacity = min(0.99, alpha * 1.7);
  for (let i = n - 1; i >= 0; i--) {
    const seed = noise(f.id, 41 + i),
      vary = noise(f.id, 61 + i);
    const core = i === 0;
    const angle = spin + i * 2.399;
    const reach = core ? 0 : r * (0.27 + 0.29 * seed) * grow;
    const high = core ? 0.36 : 0.13 + 0.54 * vary;
    const q = polar(pass, p, angle, reach, r * (high * grow + 0.36 * age * age));
    const size = r * (core ? 0.56 : 0.25 + 0.17 * seed) * grow * (1 + 0.24 * age);
    // Outer lobes cool first, which leaves the last light in the middle.
    cloud(pass, q, size, age * (core ? 0.86 : 0.92 + 0.2 * vary), seed, tone, opacity);
  }
  if (!full) return;
  const heat = ease(1 - age * 2.1);
  glow(pass, pass.point(p[0], p[1] + r * 0.3, p[2]), r * (0.62 + 0.5 * grow), palette[motif], alpha * heat);
  pass.light(pass.point(p[0], p[1] + r * 0.4, p[2]), palette[motif], r * 1.9, 4.6 * alpha * ease(1.1 - age));
  rays(pass, f, p, motif, age, r, alpha);
}

function rays(pass: CombatBudget, f: Effect, p: V, motif: Motif, age: number, r: number, alpha: number) {
  if (pass.quiet || age > 0.4) return;
  const n = pass.level === 2 ? 11 : 6;
  const t = out(age * 2.6);
  const fade = alpha * ease(1 - age * 2.5);
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + noise(f.id, 80) * TAU;
    const lift = 0.16 + 0.95 * noise(f.id, 81 + i);
    const reach = r * (0.72 + 0.55 * noise(f.id, 101 + i));
    const near = reach * t * 0.52,
      far = reach * (0.2 + 0.8 * t);
    const from = polar(pass, p, a, near * cos(lift), near * sin(lift) + r * 0.08);
    const to = polar(pass, p, a, far * cos(lift), far * sin(lift) + r * 0.08);
    pass.put(spark, pass.between(from, to, r * 0.013), i % 3 ? palette[motif] : 0xfff0cd, fade);
  }
}

/** A pressure front and a rolling skirt of dust across the floor. */
export function groundBurst(
  pass: CombatBudget,
  f: Effect,
  motif: Motif,
  floor: number,
  age: number,
  r: number,
  alpha: number,
) {
  if (pass.quiet) return;
  const hit = contactAt(pass, f.x, floor, f.z);
  if (!hit.supported || hit.normal[1] < 0.4) return;
  const center = pass.point(...hit.point);
  const wet = hit.type === 'water';
  const tone = hit.type === 'snow' || motif === 'ice' ? powder : dust;
  const front = r * (0.2 + 0.94 * out(age * 2.3));
  if (age < 0.5)
    pass.put(
      blastwave,
      plane(pass, pass.point(center[0], center[1] + 0.05, center[2]), hit.normal, 0, front, 0.001, front),
      blazeTint(age, noise(f.id, 120), toneOf(motif)),
      alpha * ease(1 - age * 2),
    );
  if (wet) return;
  const n = pass.level === 2 ? 11 : pass.level ? 7 : 3;
  for (let i = 0; i < n; i++) {
    const seed = noise(f.id, 121 + i);
    const q = polar(pass, center, ((i + 0.6 * seed) * TAU) / n, front * (0.74 + 0.17 * seed));
    const y = surfaceHeight(pass.lens.layout, pass.map, q[0], q[2], center[1]);
    if (!Number.isFinite(y) || abs(y - center[1]) > 0.9) continue;
    const size = r * (0.15 + 0.11 * seed) * (0.6 + 0.9 * age);
    q[1] = y + size * 0.55;
    cloud(pass, q, size, 0.24 + 0.72 * age, seed, tone, alpha * 0.66 * ease(age * 9));
  }
}

const wreckage = [0x8d8177, 0x8b5a30, 0x5f666f, 0xa87a40];
/** A broken defense throws its own stone, timber and iron. */
export function collapse(pass: CombatBudget, f: Effect, k: number) {
  if (pass.visibleDepth(f.x, f.y + 0.8, f.z, 3) <= -3) return;
  const age = pass.quiet ? 0.4 : k;
  const alpha = max(0.62, pass.strength) * ease((1 - k) * 3.4);
  const floor = surfaceHeight(pass.lens.layout, pass.map, f.x, f.z, f.y);
  const base = Number.isFinite(floor) && abs(floor - f.y) < 1.5 ? floor : f.y;
  const n = pass.detailed ? (pass.level === 2 ? 24 : 15) : 7;
  const p = pass.point(f.x, base, f.z);
  const lobes = pass.detailed ? 8 : 3;
  for (let i = 0; i < lobes; i++) {
    const seed = noise(f.id, 200 + i);
    const size = (0.78 + 0.42 * seed) * (0.5 + 0.72 * out(age * 2.4));
    const q = polar(pass, p, i * 2.399 + seed, 1.35 * out(age * 2.2) * (0.35 + seed * 0.65), size * 0.72);
    q[1] += (i % 2) * (0.55 + 0.3 * age);
    cloud(pass, q, size, 0.62 * age, seed, dust, min(0.95, alpha * 1.5));
  }
  if (pass.quiet) return;
  if (age < 0.4) {
    const flash = pass.point(p[0], p[1] + 0.8, p[2]);
    glow(pass, flash, 1.5, palette.physical, alpha * ease(1 - age * 2.5) * 0.7);
    pass.light(flash, palette.physical, 3.4, 2.4 * alpha * ease(1 - age * 2.5));
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2.399 + noise(f.id, 220) * TAU;
    const speed = 0.9 + 1.9 * noise(f.id, 221 + i);
    const top = 0.25 + 1.25 * noise(f.id, 251 + i);
    const size = 0.085 + 0.18 * noise(f.id, 281 + i) ** 2;
    const rise = 1.4 + 2.2 * noise(f.id, 311 + i);
    const t = age * 1.05;
    // Pieces land on the floor and stay there until they fade.
    const height = top + rise * t - 5.6 * t * t;
    const landed = height <= size;
    const q = polar(pass, p, a, 0.3 + speed * out(t * 1.1), max(size * 0.7, height));
    const beam = i % 4 === 1;
    const turn = landed ? 0 : 1;
    pass.put(
      beam ? sliver : rubble,
      pass.pose(
        ...q,
        a + t * 5 * turn,
        beam && landed ? TAU / 4 : t * (5 + (i % 5)) * turn,
        i,
        size * (beam ? 0.62 : 1),
        size * (beam ? 3.4 : 1.1),
        size * (beam ? 0.62 : 0.9),
      ),
      wreckage[i % 4],
      min(0.999, alpha * 1.5),
    );
  }
}

type Trail = { id: number; start: number; x: number; y: number; z: number; r: number; tone: number };
const span = 36;
const trails = new WeakMap<CombatBudget, Trail[]>();
/** Remember where a detailed blast went off. Its smoke and embers outlive the
 * half-second event. Eight entries bound the whole layer. */
export function linger(pass: CombatBudget, f: Effect, p: V, motif: Motif, r: number) {
  if (pass.quiet || pass.level === 0) return;
  let pool = trails.get(pass);
  if (!pool) {
    pool = Array.from({ length: 8 }, () => ({ id: -1, start: -Infinity, x: 0, y: 0, z: 0, r: 0, tone: 0 }));
    trails.set(pass, pool);
  }
  let entry = pool[0];
  for (const a of pool) {
    if (a.id === f.id) return;
    if (a.start < entry.start) entry = a;
  }
  entry.id = f.id;
  entry.start = f.start;
  entry.x = p[0];
  entry.y = p[1];
  entry.z = p[2];
  entry.r = r;
  entry.tone = toneOf(motif);
}

const embers = [palette.fire, palette.ice, palette.lightning, palette.poison, palette.arcane];
export function drawTrails(pass: CombatBudget) {
  if (pass.reset) trails.delete(pass);
  const pool = trails.get(pass);
  if (!pool || pass.quiet) return;
  // The entries keep a fixed order, so overlapping smoke cannot flicker.
  for (const s of pool) {
    const ticks = pass.tick - s.start;
    if (ticks < 5 || ticks >= span) continue;
    const k = ticks / span;
    const alpha = 0.58 * ease((ticks - 5) / 6) * ease((1 - k) * 2.2);
    const n = pass.crowded ? 1 : 3;
    for (let i = 0; i < n; i++) {
      const seed = noise(s.id, 160 + i);
      const lean = 0.3 * k * s.r;
      const q = pass.point(
        s.x + lean + s.r * 0.24 * sin(i * 2.399 + seed * TAU),
        s.y + s.r * (0.34 + 0.23 * i + 0.62 * k),
        s.z + s.r * 0.24 * cos(i * 2.399 + seed * TAU),
      );
      cloud(pass, q, s.r * (0.27 + 0.05 * i + 0.2 * k), 0.47 + 0.5 * k, seed, s.tone, alpha);
    }
    if (pass.crowded) continue;
    const count = pass.level === 2 ? 12 : 6;
    for (let i = 0; i < count; i++) {
      const seed = noise(s.id, 170 + i),
        lift = noise(s.id, 190 + i);
      const a = i * 2.399 + sin(k * 5 + i) * 0.4;
      const d = s.r * (0.2 + 0.55 * seed) * (0.8 + 0.4 * k);
      const h = s.r * (0.1 + (0.35 + 0.95 * lift) * out(k * 1.2));
      const q = pass.point(s.x + sin(a) * d + 0.3 * k * s.r, s.y + h, s.z + cos(a) * d);
      const size = 0.017 + 0.019 * lift;
      const flicker = 0.62 + 0.38 * sin(ticks * 1.3 + i * 2.1);
      pass.put(
        spark,
        pass.pose(...q, a, 0.4 * sin(k * 9 + i), 0, size, size * 3.4, size),
        embers[s.tone],
        ease((1 - k) * 1.9) * flicker,
      );
    }
  }
}
