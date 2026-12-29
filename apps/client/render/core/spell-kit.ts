import { enemyShape } from '../../../../packages/content';
import type { Effect, Enemy } from '../../../../packages/sim/types';
import type { Point } from '../../../../packages/content/layout';
import type { Anchor } from '../actors/arms';
import type { View } from './api';
import type { CombatBudget, Form } from './combat-budget';
import { ease, out, glow, polar, noise } from './combat-motion';
import { boundary, contactAt, cracks, displace, surfaceHeight } from './surface-response';
import { type V, sin, cos, clamp, min, max, atan2, PI, TAU } from './sculpt';
import { ray, spells, spark } from './combat-shapes';

export type Mission = Extract<View, { mode: 'mission' }>;
export type Spell = (pass: CombatBudget, effect: Effect, age: number, view: Mission, anchor?: Anchor) => void;

export const facing = (pass: CombatBudget) => atan2(pass.lens.forward[0], pass.lens.forward[2]);
export const strength = (pass: CombatBudget, k: number) => pass.strength * ease((1 - k) * 3.1);
export const phase = (pass: CombatBudget, k: number) => (pass.quiet ? 0.39 : k);
export const origin = (pass: CombatBudget, p: Point, y = 0) => pass.point(p.x, p.y + y, p.z);
// The HUD anchors health bars 0.31 m above this same catalog silhouette.
export const markHeight = (e: Enemy) => enemyShape(e).height + 0.11;
export const surface = (pass: CombatBudget, x: number, y: number, z: number) =>
  surfaceHeight(pass.lens.layout, pass.map, x, z, y);
export function base(pass: CombatBudget, f: Point) {
  return pass.point(f.x, max(surface(pass, f.x, f.y, f.z) + 0.04, f.y), f.z);
}
export function grow(pass: CombatBudget, k: number, delay = 0) {
  return pass.quiet ? 1 : out(4.6 * (k - delay)) * ease((1 - k) * 4.2);
}
export function edge(pass: CombatBudget, f: Effect, k: number, color: number) {
  if (f.radius > 0.6) boundary(pass, origin(pass, f), f.radius, color, strength(pass, k) * 0.4);
}
export function trail(pass: CombatBudget, start: V, end: V, width: number, c: number, a: number) {
  pass.put(ray, pass.between(start, end, width), c, a, 'body');
}
export function arcPoint(pass: CombatBudget, a: V, b: V, k: number, arc: number) {
  return pass.point(
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k + sin(PI * k) * arc,
    a[2] + (b[2] - a[2]) * k,
  );
}
/** Resolve the same contact once for both the ground split and its ejected chips. */
export function fracture(pass: CombatBudget, f: Effect, k: number, r: number, c: number, yaw?: number) {
  const hit = contactAt(pass, f.x, f.y, f.z);
  if (!hit.supported) return;
  const n = pass.detailed ? 7 : 3;
  const a = strength(pass, k);
  for (let i = 0; i < n; i++) {
    const angle = (yaw ?? noise(f.id, 1) * TAU) + i * 2.399;
    cracks(pass, hit, angle, r * grow(pass, k) * (0.43 + 0.53 * noise(f.id, i)), c, 0.65 * a);
  }
  if (pass.density < 2) displace(pass, hit, f.id, k, r, yaw);
}

/** Short motion at a real socket. Losing the socket never relocates a
 * detached impact to a different hero. */
export function flourish(pass: CombatBudget, socket: V, form: Form, k: number, c: number, r: number) {
  const t = phase(pass, k),
    a = strength(pass, k);
  const height = r * (0.62 + 0.38 * sin(t * PI));
  pass.put(
    form,
    pass.pose(socket[0], socket[1] + height * 0.55, socket[2], facing(pass), -0.12, 0.37 - 0.74 * t, height),
    c,
    a,
  );
  if (!pass.quiet) glow(pass, socket, 0.99 * height, c, 0.47 * a);
}

export function plumeFan(pass: CombatBudget, p: V, yaw: number, k: number, c: number, r: number) {
  const t = phase(pass, k),
    a = strength(pass, k);
  const n = pass.detailed ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const offset = i - (n - 1) * 0.5;
    const tilt = (offset * 0.76) / (n - 1);
    const b = polar(
      pass,
      p,
      yaw + tilt,
      r * (0.42 + 0.47 * out(t * 3)),
      r * (0.17 + 0.14 * sin(PI * t) - Math.abs(tilt) * 0.11),
    );
    const h = r * (0.17 + 0.16 * sin(t * PI));
    pass.put(spells.feather, pass.pose(...b, yaw + tilt, 1.08, -tilt * 1.41, h, h, h), c, a);
    if (pass.detailed) pass.put(spark, pass.between(p, b, 0.028), c, a * 0.9);
  }
}

/** Crown the perimeter with staggered solids. Shorten near-side pieces
 * rather than obscuring a target between the caster and the far bank. */
export function formation(
  pass: CombatBudget,
  f: Effect,
  k: number,
  shape: Form,
  c: number,
  r: number,
  h: number,
  n: number,
) {
  const p = base(pass, f);
  const angle0 = 0.26 + noise(f.id, 0) * TAU;
  const yaw = facing(pass);
  const a = strength(pass, k),
    t = phase(pass, k);
  for (let i = 0; i < n; i++) {
    const angle = angle0 + (i * TAU) / n;
    const d = r * (0.67 + noise(f.id, 3 + i) * 0.29);
    const q = polar(pass, p, angle, d);
    const floor = surface(pass, q[0], p[1], q[2]);
    if (!Number.isFinite(floor) || Math.abs(floor - p[1]) > 2.6) continue;
    const size =
      h *
      (0.72 + 0.37 * noise(f.id, i + 5)) *
      grow(pass, k, (i % 3) * 0.059) *
      (1 - 0.6 * clamp(-cos(angle - yaw)));
    if (size < 0.015) continue;
    q[1] = floor - 0.022;
    const width = min(1.46, 0.54 * size);
    pass.put(shape, pass.pose(...q, angle, 0.096 + 0.16 * t, 0, width, size, width), c, a);
  }
}
