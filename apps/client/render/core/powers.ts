import { BossId, ElementId } from '../../../../packages/content/ids';
import type { Effect } from '../../../../packages/sim/types';
import type { CombatBudget } from './combat-budget';
import { blazeTint, ease, glow, noise, out, polar, puff } from './combat-motion';
import {
  blastwave,
  droplet,
  eddy,
  fallingStar,
  flame,
  foam,
  gleam,
  prism,
  ray,
  shard,
  spark,
  spells,
  splash,
  voidHeart,
} from './combat-shapes';
import { abs, atan2, clamp, cos, hypot, max, min, PI, sin, sub, TAU, unit, type V } from './sculpt';
import { base, fracture, strength } from './spell-kit';
import { boundary, contactAt, cracks, surfaceHeight } from './surface-response';

type Paint = (pass: CombatBudget, f: Effect, k: number) => void;
const pale = 0xfff6e2;
const ember = 0xff9a2e;
const frost = 0x9fe6ff;
const storm = 0xffe75c;
const abyss = 0xa276ff;
const between = (a: V, b: V, t: number): V => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const end = (pass: CombatBudget, f: Effect) => (f.to ? pass.point(f.to.x, f.to.y, f.to.z) : undefined);
/** Seconds since the effect began, held still for reduced motion. */
const seconds = (pass: CombatBudget, f: Effect) => (pass.quiet ? 0.4 : (pass.tick - f.start) / 30);
const ground = (pass: CombatBudget, x: number, z: number, y: number): V => [
  x,
  surfaceHeight(pass.lens.layout, pass.map, x, z, y + 0.5),
  z,
];
/** A flame that stands on the ground and leans away from `yaw`. */
function tongue(pass: CombatBudget, p: V, yaw: number, size: number, alpha: number, lean = 0.3) {
  if (size > 0.04)
    pass.put(
      flame,
      pass.pose(p[0], p[1] - 0.05, p[2], yaw, lean, 0, size * 0.52, size * 1.5, size * 0.52),
      pale,
      alpha,
    );
}

/** Colors of the burning shock ring, as the explosion shader numbers them. */
const fire = 0,
  ice = 1,
  rift = 2,
  poison = 3,
  water = 4;
function ring(pass: CombatBudget, p: V, r: number, tone: number, id: number, alpha: number) {
  if (pass.quiet || r < 0.1) return;
  pass.put(
    blastwave,
    pass.pose(p[0], p[1] + 0.13, p[2], 0, 0, 0, r),
    blazeTint(0, noise(id, 120), tone),
    alpha,
  );
}
/** Oathfire: rows of fire roll away from the shield. More embers, more rows. */
const oathfire: Paint = (pass, f, k) => {
  if (!f.to) return;
  const p = base(pass, f),
    yaw = atan2(f.to.x - f.x, f.to.z - f.z);
  const a = strength(pass, k),
    front = pass.quiet ? 0.8 : out(k * 1.9);
  const embers = f.amount ?? 1;
  const rows = min(3, 1 + Math.floor(embers / 2));
  const n = pass.detailed ? 9 : 5;
  for (let row = 0; row < rows; row++) {
    const r = f.radius * front * (1 - row * 0.21);
    if (r < 0.7) continue;
    for (let i = 0; i < n; i++) {
      const side = (i / (n - 1) - 0.5) * 1.4 + 0.08 * (noise(f.id, i + row * 9) - 0.5);
      const at = ground(pass, p[0] + sin(yaw + side) * r, p[2] + cos(yaw + side) * r, p[1]);
      if (abs(at[1] - p[1]) > 2) continue;
      const size = (0.55 + 0.13 * embers) * (0.75 + 0.5 * noise(f.id, i * 3 + row)) * (1 - 0.18 * row);
      tongue(pass, at, yaw + side, size * ease(k * 9), a);
      if (!row && pass.detailed)
        pass.put(
          spark,
          pass.between(polar(pass, p, yaw + side, r * 0.55, 0.7), polar(pass, p, yaw + side, r, 0.9), 0.07),
          ember,
          a,
        );
    }
  }
  boundary(pass, p, f.radius * front, ember, 0.8 * a, yaw, 1.4);
  glow(pass, polar(pass, p, yaw, f.radius * front * 0.8, 0.8), 1.4 + 0.3 * embers, ember, 0.6 * a);
};
/** Thornburst: briars break the ground in rings and hook back over the hero. */
const thornburst: Paint = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k);
  const n = pass.detailed ? 20 : 9;
  for (let i = 0; i < n; i++) {
    const angle = i * 2.399,
      far = Math.sqrt((i + 1.5) / (n + 1)) * f.radius * 0.94;
    const grown = pass.quiet ? 1 : out((k - (far / f.radius) * 0.14) * 6);
    const at = ground(pass, p[0] + sin(angle) * far, p[2] + cos(angle) * far, p[1]);
    if (grown <= 0 || abs(at[1] - p[1]) > 1.6) continue;
    const size = (0.75 + 0.55 * noise(f.id, i)) * grown;
    pass.put(
      spells.root,
      pass.pose(...at, angle + 0.5, 0.18, 0, size * 0.62, size * 1.25, size * 0.62),
      i % 3 ? 0x7fd63e : 0xc9f56a,
      a,
    );
  }
  boundary(pass, p, f.radius, 0x9be04a, 0.7 * a);
  ring(pass, p, f.radius * out(k * 2.2), poison, f.id, 0.8 * a);
  glow(pass, [p[0], p[1] + 0.8, p[2]], 2, 0x9be04a, a * (1 - k));
};
/** Floodgate: a rolling crest leaves the defense on every side. */
const floodgate: Paint = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k),
    t = pass.quiet ? 0.6 : out(k * 1.5);
  const r = max(0.8, f.radius * t);
  const n = pass.detailed ? 26 : 12;
  for (let i = 0; i < n; i++) {
    const angle = ((i + noise(f.id, 3)) * TAU) / n;
    const at = ground(pass, p[0] + sin(angle) * r, p[2] + cos(angle) * r, p[1]);
    if (abs(at[1] - p[1]) > 1.8) continue;
    const high = (1.3 + 0.35 * sin(((i % n) * TAU * 3) / n)) * sin(PI * min(1, 0.22 + 0.78 * k));
    const foot = polar(pass, at, angle + 0.12, -1.7, 0.15),
      crest = polar(pass, at, angle, 0.25, high);
    pass.put(splash, pass.between(foot, crest, 0.95), i % 2 ? 0x5acaff : 0x8fe4ff, a);
    if (i % 2) puff(pass, crest, 0.8, 0xe2f6ff, 0.4 * a, 0.5);
    if (pass.detailed && i % 2)
      pass.put(
        droplet,
        pass.pose(at[0], at[1] + high + 0.5 * noise(f.id, i), at[2], angle, 0.5, 0, 0.11),
        0xd8f6ff,
        a,
      );
  }
  // White water runs along the front of the wave.
  for (const [size, y] of [
    [1, 0.3],
    [0.94, 0.55],
  ])
    pass.put(foam, pass.pose(p[0], p[1] + y, p[2], k * 2 * y, 0, 0, r * size, 1, r * size), 0xe2f6ff, a);
  for (const back of [1, 0.82, 0.6]) ring(pass, p, r * back, water, f.id + back, back * a);
  boundary(pass, p, r, 0xbfeaff, 0.8 * a);
};
/** Refraction: a cut shard crosses the gap and leaves its light behind. */
const refraction: Paint = (pass, f, k) => {
  const to = end(pass, f);
  if (!to) return;
  const from: V = [f.x, f.y, f.z];
  const a = strength(pass, k);
  const tone = [frost, 0xd3a6ff, 0xff9ad0][f.id % 3];
  const head = pass.quiet ? to : between(from, to, min(1, k * 2.6));
  const dir = unit(sub(to, from));
  pass.put(ray, pass.between(between(from, head, clamp(k * 1.2)), head, 0.06), tone, a);
  const yaw = atan2(dir[0], dir[2]),
    pitch = atan2(hypot(dir[0], dir[2]), dir[1]);
  pass.put(prism, pass.pose(...head, yaw, pitch, 0, 0.13, 0.4, 0.13), tone, a);
  if (k < 0.3) return;
  const burst = out((k - 0.3) * 2);
  pass.put(gleam, pass.pose(...to, k * 4, PI / 2, 0, 0.75 * (1 - k)), pale, a);
  for (let i = 0; i < 5; i++) {
    const d: V = [sin(i * 1.26), 0.5 * (noise(f.id, i) - 0.2), cos(i * 1.26)];
    const tip: V = [to[0] + d[0] * burst, to[1] + d[1] * burst, to[2] + d[2] * burst];
    pass.put(spark, pass.between(between(to, tip, 0.5), tip, 0.05), tone, a);
  }
  glow(pass, to, 0.9, tone, a);
};
/** Whiteout: wind and ice turn where the hero stood, for as long as it bites. */
const whiteout: Paint = (pass, f, k) => {
  const p = base(pass, f),
    t = seconds(pass, f);
  const a = max(0.6, pass.strength) * ease(k * 14) * ease((1 - k) * 7);
  const n = pass.detailed ? 26 : 12;
  for (let i = 0; i < n; i++) {
    const r = f.radius * (0.25 + 0.72 * noise(f.id, i));
    const angle = i * 2.399 + (t * 3.4) / (0.55 + r * 0.28);
    const y = 0.2 + 2.1 * ((noise(f.id, i + 40) + t * 0.3) % 1);
    const head = polar(pass, p, angle, r, y);
    pass.put(
      ray,
      pass.between(polar(pass, p, angle - 0.26, r, y - 0.05), head, 0.022),
      i % 3 ? 0xdff5ff : frost,
      0.75 * a,
    );
    if (i % 4 === 0) pass.put(shard, pass.pose(...head, angle, 0.7, t * 3, 0.14, 0.34, 0.14), 0xffffff, a);
  }
  for (let i = 0; i < (pass.detailed ? 9 : 4); i++) {
    const angle = i * 2.399 - t * 0.7;
    puff(pass, polar(pass, p, angle, f.radius * (0.3 + 0.15 * (i % 4)), 0.8), 1.9, 0xe6f5ff, 0.55 * a, 1.2);
    // Rime grows along the rim, so the edge that freezes is plain to see.
    const rim = ground(
      pass,
      p[0] + sin(i * 0.7) * f.radius * 0.93,
      p[2] + cos(i * 0.7) * f.radius * 0.93,
      p[1],
    );
    const size = (0.55 + 0.35 * noise(f.id, i + 70)) * ease(k * 16);
    if (abs(rim[1] - p[1]) < 1.6)
      pass.put(shard, pass.pose(...rim, i, 0.25, 0, size * 0.4, size, size * 0.4), 0xffffff, a);
  }
  ring(pass, p, f.radius, ice, f.id, 0.45 * a);
  for (const side of [-1, 1])
    pass.put(
      eddy,
      pass.pose(p[0], p[1] + 0.15, p[2], t * 2.1 * side, 0, 0, f.radius * 0.9, 1.5, f.radius * 0.9),
      0xbfeaff,
      0.5 * a,
    );
  boundary(pass, p, f.radius, frost, 0.8 * a);
};
/** Fissure: the ground splits ahead and a wall of fire follows the crack. */
const fissure: Paint = (pass, f, k) => {
  if (!f.to) return;
  const dx = f.to.x - f.x,
    dz = f.to.z - f.z,
    length = hypot(dx, dz) || 1,
    yaw = atan2(dx, dz);
  const a = strength(pass, k),
    front = pass.quiet ? 1 : out(k * 3.4);
  const n = Math.ceil(length / (pass.detailed ? 0.8 : 1.4));
  for (let i = 0; i < n; i++) {
    const along = (i + 0.7) / n;
    if (along > front) break;
    const sway = 0.42 * sin(i * 1.9 + f.id);
    const at = ground(pass, f.x + dx * along + cos(yaw) * sway, f.z + dz * along - sin(yaw) * sway, f.y);
    if (abs(at[1] - f.y) > 1.5) continue;
    if (i % 2 === 0) {
      const hit = contactAt(pass, ...at);
      if (hit.supported) cracks(pass, hit, yaw + 0.4 * (noise(f.id, i) - 0.5), 2, ember, a);
    }
    const age = pass.quiet ? 0.4 : clamp((front - along) * 2.6);
    const size = (0.75 + 0.55 * noise(f.id, i + 20)) * sin(PI * min(0.8, 0.2 + age)) * (1 - 0.75 * k);
    tongue(pass, at, yaw + i, size, a, 0.12);
    if (pass.detailed && i % 3 === 0) glow(pass, [at[0], at[1] + 0.5, at[2]], 1.3, ember, 0.45 * a);
  }
};
/** Skydive: the bolt that came down with the hero. */
const skydive: Paint = (pass, f, k) => {
  const p = base(pass, f),
    a = strength(pass, k);
  const fade = a * (1 - k) ** 0.5;
  const step = pass.quiet ? 0 : Math.floor((pass.tick - f.start) / 3);
  let last: V = [p[0], p[1] + 0.05, p[2]];
  const n = pass.detailed ? 9 : 5;
  for (let i = 1; i <= n; i++) {
    const wild = 0.9 * (i / n);
    const next: V = [
      p[0] + (noise(f.id + step, i) - 0.5) * 2 * wild,
      p[1] + (i / n) * 11,
      p[2] + (noise(f.id + step, i + 20) - 0.5) * 2 * wild,
    ];
    pass.put(ray, pass.between(last, next, 0.19 * (1 - k)), storm, fade);
    pass.put(ray, pass.between(last, next, 0.075), 0xffffff, fade);
    last = next;
  }
  const r = f.radius * (pass.quiet ? 0.9 : out(k * 2.4));
  for (let i = 0; i < (pass.detailed ? 9 : 5); i++) {
    const angle = (i * TAU) / 9 + noise(f.id, 50);
    const a1 = polar(pass, p, angle, r * 0.45, 0.16),
      a2 = polar(pass, p, angle + 0.22 * (i % 2 ? 1 : -1), r * 0.74, 0.3),
      a3 = polar(pass, p, angle, r, 0.1);
    pass.put(ray, pass.between(a1, a2, 0.03), storm, a);
    pass.put(ray, pass.between(a2, a3, 0.018), pale, a);
  }
  ring(pass, p, r, water, f.id, 0.9 * a);
  fracture(pass, f, k, f.radius * 0.55, storm);
  boundary(pass, p, f.radius, storm, 0.6 * a);
  glow(pass, [p[0], p[1] + 1, p[2]], 3.2, storm, fade);
};
/** Alignment: a moon or a sun falls onto its mark and breaks open. */
const alignment: Paint = (pass, f, k) => {
  const sun = f.element === ElementId.Fire;
  const tone = sun ? ember : frost;
  const p = base(pass, f);
  if (f.kind === 'mark') {
    const t = pass.quiet ? 0.6 : k * k;
    const at: V = [p[0] - 3.2 * (1 - t), p[1] + 0.6 + 9 * (1 - t), p[2]];
    const size = sun ? 0.95 : 0.85;
    if (sun) pass.put(fallingStar, pass.pose(...at, k * 3, k * 2, 0, size * 0.72), 0xffffff, 1);
    else {
      // The moon is a pale disc seen from wherever the hero stands.
      const { right, up, forward } = pass.lens;
      for (let i = 0; i < 11; i++) {
        const point = (n: number, r: number): V => {
          const angle = 0.5 + n * 0.42;
          const x = cos(angle) * r,
            y = sin(angle) * r;
          return [0, 1, 2].map((d) => at[d] + right[d] * x + up[d] * y - forward[d] * 0.1) as V;
        };
        const thick = 0.24 * sin((PI * (i + 0.6)) / 11.2);
        pass.put(ray, pass.between(point(i, size * 1.25), point(i + 1, size * 1.25), thick), 0xe2f8ff, 1);
      }
    }
    pass.put(ray, pass.between([at[0] - 1.1, at[1] + 3.1, at[2]], at, 0.28), tone, 0.5);
    glow(pass, at, size * 2.6, tone, 0.8);
    boundary(pass, p, f.radius, tone, 0.9);
    return;
  }
  const a = strength(pass, k),
    grown = pass.quiet ? 1 : out(k * 3);
  const n = pass.detailed ? 15 : 7;
  for (let i = 0; i < n; i++) {
    const angle = i * 2.399,
      far = f.radius * 0.88 * Math.sqrt((i + 0.6) / n) * (sun ? grown : 1);
    const at = ground(pass, p[0] + sin(angle) * far, p[2] + cos(angle) * far, p[1]);
    if (abs(at[1] - p[1]) > 1.6) continue;
    const size = (0.7 + 0.5 * noise(f.id, i)) * (sun ? 1 - 0.5 * k : grown);
    if (sun) tongue(pass, at, angle, size * 1.15, a);
    else pass.put(shard, pass.pose(...at, angle, 0.3, 0, size * 0.36, size * 1.3, size * 0.36), 0xffffff, a);
  }
  ring(pass, p, f.radius * grown, sun ? fire : ice, f.id, a);
  boundary(pass, p, f.radius, tone, 0.7 * a);
  glow(pass, [p[0], p[1] + 0.9, p[2]], f.radius * 0.8, tone, a * (1 - k));
};
/** Severed chains: links haul a neighbour to the fallen foe, then snap. */
const severed: Paint = (pass, f, k) => {
  const to = end(pass, f);
  if (!to) return;
  const held: V = [f.x, f.y, f.z];
  const a = min(1, strength(pass, k) * 1.4);
  const near = between(held, to, pass.quiet ? 0.2 : 0.75 * ease(k * 2.2));
  const length = hypot(...sub(to, near));
  const dir = unit(sub(to, near)),
    yaw = atan2(dir[0], dir[2]),
    pitch = atan2(hypot(dir[0], dir[2]), dir[1]);
  const n = clamp(Math.ceil(length / 0.42), 1, pass.detailed ? 20 : 9);
  for (let i = 0; i < n; i++) {
    const at = between(near, to, (i + 0.5) / n);
    at[1] += 0.18 * sin(((i + 0.5) / n) * PI * 2 + k * 9) * (1 - k);
    // Alternate links sit at right angles, drawn as two short bars each.
    const side: V = i % 2 ? [0, 0.085, 0] : [cos(yaw) * 0.085, 0, -sin(yaw) * 0.085];
    for (const s of [-1, 1]) {
      const c: V = [at[0] + side[0] * s, at[1] + side[1] * s, at[2] + side[2] * s];
      const half = (length / n) * 0.55;
      const d: V = [dir[0] * half, dir[1] * half, dir[2] * half];
      pass.put(
        ray,
        pass.between([c[0] - d[0], c[1] - d[1], c[2] - d[2]], [c[0] + d[0], c[1] + d[1], c[2] + d[2]], 0.045),
        i % 2 ? 0xe0c2ff : 0xb5a7c9,
        a,
      );
    }
  }
  pass.put(prism, pass.pose(...near, yaw, pitch, 0, 0.14, 0.36, 0.14), 0xd59aff, a);
  if (k > 0.3) pass.put(gleam, pass.pose(...near, k * 5, PI / 2, 0, 1.1 * (1 - k)), 0xf1d9ff, a);
  glow(pass, near, 0.9, 0xc25cf0, 0.8 * a);
};
/** Collapse: a dark heart drinks the light around it, then lets go. */
const collapse: Paint = (pass, f, k) => {
  const p = base(pass, f),
    t = seconds(pass, f);
  if (f.kind === 'pull') {
    const grown = pass.quiet ? 0.8 : ease(k * 1.5);
    const heart: V = [p[0], p[1] + 1.2, p[2]];
    pass.put(voidHeart, pass.pose(...heart, t * 2, 0, 0, 0.35 + 0.5 * grown), 0xffffff, 1);
    for (const [side, r] of [
      [1, 0.94],
      [-1, 0.6],
    ])
      pass.put(
        eddy,
        pass.pose(p[0], p[1] + 0.25, p[2], -t * 5 * side, 0, 0, f.radius * r, 1.5, f.radius * r),
        abyss,
        0.85,
      );
    const n = pass.detailed ? 20 : 9;
    for (let i = 0; i < n; i++) {
      const fall = (noise(f.id, i) + t * 1.5) % 1,
        r = f.radius * (1 - fall) ** 1.4;
      const angle = i * 2.399 + fall * 1.9;
      const head = polar(pass, p, angle, r, 0.25 + fall);
      const tail = polar(pass, p, angle - 0.16, r + 0.9, 0.2 + fall * 0.8);
      pass.put(spark, pass.between(tail, head, 0.06), i % 3 ? abyss : pale, ease(fall * 5));
    }
    boundary(pass, p, f.radius, abyss, 0.8);
    glow(pass, heart, 2.2, abyss, 0.6);
    return;
  }
  const a = strength(pass, k),
    r = f.radius * (pass.quiet ? 0.9 : out(k * 2.6));
  for (let i = 0; i < (pass.detailed ? 16 : 8); i++) {
    const angle = (i * TAU) / 16 + noise(f.id, 1),
      rise = 0.3 + 1.6 * noise(f.id, i);
    pass.put(
      spark,
      pass.between(
        polar(pass, p, angle, r * 0.35, 0.8 + rise * 0.2),
        polar(pass, p, angle, r * 1.1, 0.5 + rise),
        0.1,
      ),
      i % 2 ? abyss : pale,
      a,
    );
  }
  for (const size of [1, 0.7]) ring(pass, p, r * size, rift, f.id, a);
  fracture(pass, f, k, f.radius * 0.8, abyss);
  boundary(pass, p, f.radius, abyss, 0.7 * a);
  glow(pass, [p[0], p[1] + 1.1, p[2]], 3, 0xd9c4ff, a * (1 - k));
};
const paints: Record<number, Paint> = {
  [BossId.CinderMarshal]: oathfire,
  [BossId.ThornRegent]: thornburst,
  [BossId.Millbreaker]: floodgate,
  [BossId.QuartzMaw]: refraction,
  [BossId.RimeMatron]: whiteout,
  [BossId.MoltenColossus]: fissure,
  [BossId.TempestRoc]: skydive,
  [BossId.PaleAstronomer]: alignment,
  [BossId.ChainSovereign]: severed,
  [BossId.RiftArchitect]: collapse,
};
/** Draw what a power of boss equipment did. The effect always comes from the simulation. */
export function powerEffect(pass: CombatBudget, f: Effect, k: number) {
  paints[f.power!]?.(pass, f, k);
}
