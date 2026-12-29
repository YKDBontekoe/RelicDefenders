import type { CombatBudget } from './combat-budget';
import { ease, glow, noise, out, polar, puff } from './combat-motion';
import {
  arcaneRune,
  droplet,
  eddy,
  flame,
  gleam,
  leaf,
  prism,
  ray,
  shard,
  shortArc,
  spark,
} from './combat-shapes';
import { type V, TAU, sin, cos, clamp, min, max } from './sculpt';

// These are visual motifs. Only the first five are damage types in the catalog.
export const palette = {
  physical: 0xffb358,
  fire: 0xff6327,
  ice: 0x5bcfff,
  lightning: 0xb98aff,
  poison: 0xb4ec42,
  arcane: 0x55daff,
  shadow: 0x9567ee,
  holy: 0xffce52,
  nature: 0x8bef8a,
  water: 0x74d9ff,
};
export type Motif = keyof typeof palette;
const motifs: Motif[] = ['physical', 'fire', 'ice', 'lightning', 'poison'];
export function element(id: number, fallback: Motif = 'physical') {
  return id > 0 && id < motifs.length ? motifs[id] : fallback;
}

/** Preserve the endpoints on every level. The interior joints writhe with
 * intermittent short-lived forks, without inventing secondary targets. */
export function lightning(
  pass: CombatBudget,
  from: V,
  to: V,
  id: number,
  k: number,
  width: number,
  color: number,
  alpha: number,
  fork: boolean,
  arch = 0,
) {
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    dz = to[2] - from[2];
  const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (distance < 0.05 || alpha < 0.025) return;
  if (arch === 0 && pass.crowded) {
    pass.put(shortArc, pass.between(from, to, min(distance * 0.046, width * 1.24)), color, alpha);
    return;
  }
  const length = Math.sqrt(dx * dx + dz * dz) || 1;
  const detail = fork && pass.detailed;
  const count = detail ? clamp(Math.round(distance * 2.7), 7, 14) : 5;
  const swing = min(detail ? 0.49 : 0.24, distance * 0.19);
  const phase = pass.quiet ? 0 : k * 14;
  if (!detail && pass.crowded) {
    // Keep the high bend above the crowd and both confirmed endpoints.
    // Use two pre-bent meshes instead of posing each intermediate segment.
    const side = swing * sin(phase + id);
    const bend = pass.point(
      from[0] + dx * 0.5 + (dz * side) / length,
      from[1] + dy * 0.5 + arch,
      from[2] + dz * 0.5 - (dx * side) / length,
    );
    pass.put(shortArc, pass.between(from, bend, width * 1.17), 0xe1fcff, alpha);
    pass.put(shortArc, pass.between(bend, to, width * 0.96), color, alpha);
    return;
  }
  let p = from;
  for (let i = 1; i <= count; i++) {
    const t = i / count;
    const seed = id * 16 + i;
    const jitter = sin(phase + noise(seed, 1) * TAU);
    const amplitude = i === count ? 0 : swing * (0.62 + 0.38 * sin(t * Math.PI));
    const offset = amplitude * (0.4 * jitter + noise(seed, 0) - 0.5);
    const lift = amplitude * (0.33 * cos(phase + seed) + noise(seed, 2) - 0.14) + arch * 4 * t * (1 - t);
    const q = pass.point(
      from[0] + dx * t + (dz * offset) / length,
      from[1] + dy * t + lift,
      from[2] + dz * t - (dx * offset) / length,
    );
    pass.put(ray, pass.between(p, q, width * (1.12 - 0.42 * t)), 0xe1fcff, alpha);
    if (detail) {
      pass.put(ray, pass.between(p, q, width * 2.35), color, alpha * 0.21);
      if (i % 4 === 2) {
        const side = i % 8 === 2 ? -1 : 1;
        const tip = pass.point(
          q[0] + (dz * side * 0.38) / length,
          q[1] + 0.13 + 0.28 * noise(id, i),
          q[2] - (dx * side * 0.38) / length,
        );
        const end = pass.point(
          tip[0] + (dx * 0.27) / distance,
          tip[1] + side * 0.28,
          tip[2] + (dz * 0.27) / distance,
        );
        pass.put(ray, pass.between(q, tip, width * 0.63), color, alpha * 0.86);
        pass.put(ray, pass.between(tip, end, width * 0.34), 0xe1daff, alpha * 0.7);
      }
    }
    p = q;
  }
}

/** A palette accent travelling with the source silhouette. It can be
 * applied to a staff orb, a blade hit or a whole detonation. */
export function infuse(
  pass: CombatBudget,
  motif: Motif,
  p: V,
  id: number,
  k: number,
  r: number,
  opacity: number,
  count: number,
) {
  const c = palette[motif];
  const t = pass.quiet ? 0.29 : k;
  const fade = ease((1 - k) * 2);
  const a = opacity * fade;
  if (a < 0.02) return;
  const spin = noise(id, 0) * TAU;
  for (let i = 0; i < count; i++) {
    const seed = id * 7 + i;
    const angle = i * 2.399 + spin;
    const size = r * (0.44 + noise(seed, 8) * 0.46);
    const spread = (0.12 + 0.65 * out(t * 1.6)) * size;
    const rise = (0.095 + 0.59 * sin(t * 2.92)) * size;
    const q = polar(pass, p, angle, spread, rise);
    switch (motif) {
      case 'fire': {
        const d = polar(pass, p, angle, spread * 0.48, t * t * 0.36 * size);
        const h = size * (0.17 + 1.12 * sin(2.94 * t + 0.14));
        const w = size * (0.15 + 0.28 * sin(t * 3));
        pass.put(flame, pass.pose(...d, angle + t * 0.45, 0.68 - t * 0.49, 0, w, h, w), 0xfff2d5, a);
        break;
      }
      case 'ice': {
        const w = size * 0.091;
        pass.put(
          shard,
          pass.pose(
            ...q,
            angle,
            t * (4 + noise(seed, 2) * 5),
            t * (2 + noise(seed, 3) * 5),
            w,
            size * 0.36,
            w,
          ),
          0xb8edff,
          a,
        );
        break;
      }
      case 'lightning':
        lightning(pass, p, q, seed, t, min(0.038, 0.014 * size), c, a, i === 0);
        break;
      case 'poison':
      case 'water': {
        const w = size * (motif === 'water' ? 0.054 : 0.136);
        pass.put(droplet, pass.pose(...q, angle, t * 2.2, 0, w, w * (2 - 1.11 * t), w), c, a);
        if (motif === 'poison' && pass.detailed && !(i % 3))
          puff(pass, q, size * (0.24 + 0.34 * t), c, a * 0.48);
        break;
      }
      case 'arcane':
        pass.put(arcaneRune, pass.pose(...q, angle + t * 2.5, 0.13, t * 0.7, size * 0.21), c, a);
        break;
      case 'shadow':
        pass.put(eddy, pass.pose(...p, angle + 3.46 * t, 0.7, -0.23, size, size * 0.36, size), c, a * 0.6);
        break;
      case 'holy':
        pass.put(
          prism,
          pass.pose(...q, angle + t * 3.1, 0.13, 0, size * 0.071, size * 0.29, size * 0.071),
          0xffeda1,
          a,
        );
        break;
      case 'nature':
        pass.put(
          leaf,
          pass.pose(...q, angle + t * 3.69, t * 4.2, sin(t * 4.1), size * 0.067, size * 0.16, size * 0.074),
          c,
          a,
        );
        break;
      case 'physical':
        pass.put(
          spark,
          pass.pose(...q, angle, 1.08 + 0.39 * t, 0, size * 0.018, size * 0.36, size * 0.018),
          c,
          a,
        );
        break;
    }
  }
}

export function flare(pass: CombatBudget, p: V, c: number, k: number, r: number, alpha: number) {
  const a = alpha * clamp(1.13 - 2.67 * k);
  if (pass.quiet || a <= 0) return;
  const size = max(0.04, r * (0.18 + 0.59 * out(k * 4)));
  pass.put(gleam, pass.billboard(...p, size, size * 0.74), 0xfff3ce, a * 0.82);
  glow(pass, p, size * 1.41, c, a * 0.87);
  pass.light(p, c, 1.14 + r * 0.94, a * 2.1);
}
