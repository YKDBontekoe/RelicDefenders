import { type V, type M, sin, cos, clamp } from './sculpt';
import type { CombatBudget } from './combat-budget';
import { radiance, smoke } from './combat-shapes';

/** Direct indexing keeps a particle's trajectory identical across levels of
 * detail and skipped frames, without touching simulation randomness. */
export function noise(id: number, index: number) {
  let n = Math.imul(id, 0x1f123bb5) ^ Math.imul(index + 1, 0x05491333);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export function ease(t: number) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

export function out(t: number) {
  return 1 - (1 - clamp(t)) ** 3;
}

export function polar(pass: CombatBudget, center: V, angle: number, r: number, y = 0) {
  return pass.point(center[0] + sin(angle) * r, center[1] + y, center[2] + cos(angle) * r);
}

export function puff(pass: CombatBudget, p: V, r: number, c: number, a: number, height = r) {
  if (a > 0 && r > 0) pass.put(smoke, pass.billboard(...p, r, height), c, a);
}

export function glow(pass: CombatBudget, p: V, r: number, c: number, a: number) {
  if (a > 0 && r > 0) pass.put(radiance, pass.billboard(...p, r), c, a);
}

/** Rotate the XZ face of a shape onto a terrain plane. The Z axis remains
 * aligned in plan with the specified yaw, even on a signed grade. */
export function plane(pass: CombatBudget, p: V, n: V, yaw: number, w: number, h: number, d: number): M {
  const sx = sin(yaw),
    sz = cos(yaw);
  const x = n[1] * sz,
    y = n[2] * sx - n[0] * sz,
    z = -n[1] * sx;
  const length = Math.sqrt(x * x + y * y + z * z);
  if (length < 0.0001) return pass.pose(...p, Math.atan2(n[0], n[2]), Math.PI / 2, 0, w, h, d);
  const m = pass.matrix();
  m[0] = (w * x) / length;
  m[4] = (w * y) / length;
  m[8] = (w * z) / length;
  m[1] = h * n[0];
  m[5] = h * n[1];
  m[9] = h * n[2];
  m[2] = (d * (y * n[2] - z * n[1])) / length;
  m[6] = (d * (z * n[0] - x * n[2])) / length;
  m[10] = (d * (x * n[1] - y * n[0])) / length;
  m[3] = p[0];
  m[7] = p[1];
  m[11] = p[2];
  return m;
}

/** The cloud shader reads an age, a seed and a tone from the three colour bytes. */
export function blazeTint(age: number, seed: number, tone: number) {
  return (Math.round(clamp(age) * 255) << 16) | (Math.round(clamp(seed) * 255) << 8) | tone;
}
