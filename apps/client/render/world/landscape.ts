import { RegionId } from '../../../../packages/content/ids';
import type { Stage } from '../core/pipeline';
import type { Layout } from '../../../../packages/content/layout';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  PI,
  TAU,
  O,
  abs,
  max,
  clamp,
  sin,
  cos,
  sides,
  sum,
  random,
  lerp,
  tint,
  blend,
} from '../core/sculpt';
import { arc, brass, ink, bolt } from '../actors/weapons';

export function pine(s: Sculpt, h: number, c: number, snow = false, seed = 1, lod = false) {
  const r = random(seed);
  s.cylinder([0, h * 0.36, 0], h * 0.041, h * 0.72, 0x48322b, Mat.Wood, 7, h * 0.015);
  for (let i = 0; i < 5; i++) {
    const y = 0.126 + i * 0.136,
      w = 0.281 - i * 0.038;
    const rings: V[][] = [];
    const n = lod ? 10 : 21;
    for (let k = 0; k < 3; k++) {
      const ring: V[] = [];
      for (let j = 0; j < n; j++) {
        const a = (TAU * j) / n + 0.62 * i;
        const spread = [w, w * 0.643, 0.011][k] * (j % 2 ? 0.854 : 1.027) * (0.89 + 0.167 * r());
        ring.push([
          h * spread * sin(a),
          h * (y + [0.01, 0.126, 0.343][k] + (j % 2 ? 0.053 : 0.001) * Number(k === 0) + r() * 0.026),
          h * spread * cos(a),
        ]);
      }
      rings.push(ring);
    }
    s.loft(rings, tint(c, 0.745 + i * 0.072), Mat.Leaf, false, false, snow ? 0xe1ecf8 : tint(c, 1.36));
  }
}
/** A lobed crown with uneven branch tips and a scalloped edge. Low detail uses
 * the same silhouette and colour gradient with fewer lobes and no sprays. */
export function broadleaf(s: Sculpt, p: V, size: number, c: number, seed: number, lod: boolean) {
  const rng = random(seed);
  const n = lod ? 12 : 22;
  const bias = rng() * TAU;
  const rings: V[][] = [];
  const spike = Array.from({ length: n }, () => rng());
  for (let i = 0; i < 4; i++) {
    const ring: V[] = [];
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n + bias + 0.137 * i;
      const ridge = spike[j];
      const r = size * [0.092, 0.953, 0.834, 0.137][i] * (0.835 + 0.29 * ridge + (j % 2 ? 0.157 : -0.078));
      const rise = [-0.571, -0.277, 0.334, 0.618][i] + (ridge - 0.5) * 0.417 + 0.088 * sin(a * 3);
      ring.push(sum(p, [sin(a) * r, rise * size, cos(a) * r * 0.865]));
    }
    rings.push(ring);
  }
  s.loft(rings, tint(c, 0.539), Mat.Leaf, false, true, tint(c, 1.389));
  if (!s.detail) return;
  for (let j = 0; j < (lod ? 6 : 14); j++) {
    const a = (TAU * (j + rng() * 0.319)) / (lod ? 6 : 14);
    const l = size * (0.81 + 0.162 * rng()),
      w = 0.283 * size;
    const h = size * (0.519 - rng() * 0.608);
    const shade = tint(c, 0.89 + 0.183 * rng());
    const top = sum(p, [sin(a) * l, h, cos(a) * l * 0.864]);
    const root = sum(p, [sin(a) * l * 0.516, h - size * 0.218, cos(a) * l * 0.51]);
    const tip = sum(top, [sin(a) * w, w * (rng() - 0.917), cos(a) * w]);
    const side = sum(top, [cos(a) * w, -w * 0.447, -sin(a) * w]);
    const end = sum(top, [-cos(a) * w * 0.774, -w * 0.219, sin(a) * w * 0.774]);
    s.tri(root, side, top, tint(shade, 1.122), Mat.Leaf);
    s.tri(top, tip, side, shade, Mat.Leaf);
    s.tri(top, tip, end, tint(shade, 0.837), Mat.Leaf);
    s.tri(tip, root, end, tint(shade, 0.671), Mat.Leaf);
  }
}
export function oak(s: Sculpt, h: number, c: number, seed = 1, lod = false) {
  const r = random(seed);
  const mid: V = [h * 0.049, h * 0.37, h * 0.016];
  s.rod([0, -0.7, 0], mid, h * 0.079, 0x553229, Mat.Wood, h * 0.051, 8);
  for (let i = 0; i < (lod ? 6 : 11); i++) {
    const k = (TAU * i) / 7 + 0.352;
    const q = (i < 7 ? 0.29 : 0.146) * h;
    const top: V = [sin(k) * q, h * (0.631 + r() * 0.156 + (i < 7 ? 0 : 0.1)), cos(k) * q];
    const joint = sum(lerp(mid, top, 0.41), [0.033 * h * cos(i), 0, 0]);
    s.rod(mid, joint, h * 0.041, 0x50302c, Mat.Wood, h * 0.021, 6);
    s.rod(joint, top, h * 0.024, 0x603e2d, Mat.Wood, h * 0.013, 6);
    const a = tint(c, 0.87 + 0.339 * r());
    const size = h * (0.172 + 0.107 * r());
    broadleaf(s, top, size, a, seed * 11 + i, lod);
    if (!lod)
      for (let j = 0; j < 4; j++) {
        const r1 = 0.26 + r() * 0.347;
        const l: V = sum(top, [sin(k + j) * size, 0.5 * size * cos(k + j), cos(k + j) * size]);
        s.oval(
          l,
          [r1 * size, r1 * size * 0.8, r1 * size],
          tint(a, 0.821),
          Mat.Leaf,
          6,
          4,
          false,
          tint(a, 1.273),
        );
      }
  }
  if (!lod)
    for (let j = 0; j < 7; j++) {
      const k = (j * TAU) / 7;
      s.rod(
        [0, 0.17 * h, 0],
        [0.191 * h * sin(k), -0.03, 0.191 * h * cos(k)],
        0.035 * h,
        0x553229,
        Mat.Wood,
        0.011 * h,
        6,
      );
    }
}
/** Reserve the rim of the launch plate and the lever pedestal, including
 * the reach of a leaning blade and the wind animation. */
export function clearOfDevices(scene: Layout, x: number, z: number, reach: number) {
  return (
    !scene.pads.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (1.13 + reach) ** 2) &&
    !scene.switches.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (0.62 + reach) ** 2)
  );
}

export function tuft(s: Sculpt, p: V, c: number, size: number, seed: number) {
  const r = random(seed);
  for (let i = 0; i < 11; i++) {
    const a = TAU * r(),
      b = TAU * r();
    const x = p[0] + size * 0.53 * sin(a),
      y = p[1],
      z = p[2] + size * 0.53 * cos(a);
    const h = size * (0.52 + 0.71 * r()),
      w = 0.168 * size;
    const tip: V = [x + sin(b) * h * 0.41, y + h, z + cos(b) * h * 0.41];
    const base = tint(c, 0.53 + 0.3 * r());
    const light = tint(c, 1.11 + 0.352 * r());
    const leaf: V = [x + w * cos(b), y, z + w * sin(b)];
    const other: V = [x - w * cos(b), y, z - w * sin(b)];
    s.quad(leaf, other, tip, tip, base, Mat.Grass, [0, 1, 0], light);
  }
}
export function boulder(s: Sculpt, p: V, r: number, c: number, seed = 1) {
  const rng = random(seed);
  const n = 6;
  const rings: V[][] = [];
  for (let i = 0; i < 3; i++) {
    const row: V[] = [];
    for (let j = 0; j < n; j++) {
      const a = (j * TAU) / n;
      const k = r * (0.769 + 0.4 * rng()) * [0.876, 1, 0.579][i];
      row.push([p[0] + sin(a) * k, p[1] + r * ([-0.31, 0.218, 0.648][i] + 0.16 * rng()), p[2] + cos(a) * k]);
    }
    rings.push(row);
  }
  s.loft(rings, tint(c, 0.81), Mat.Stone, false, true, tint(c, 1.14));
}
export function rockSpire(s: Sculpt, p: V, w: number, h: number, c: number, snow = false, seed = 1) {
  const rand = random(seed);
  const n = 8;
  const rings: V[][] = [];
  const offset = (rand() - 0.5) * w;
  for (let j = 0; j < 5; j++) {
    const frac = [0, 0.385, 0.706, 0.929, 1][j];
    const row: V[] = [];
    for (let i = 0; i < n; i++) {
      const k = (TAU * i) / n;
      const d = w * (0.78 + rand() * 0.45) * [1.16, 0.736, 0.5, 0.186, 0.06][j];
      row.push([
        p[0] + offset * frac + sin(k) * d,
        p[1] + h * (frac + (rand() - 0.5) * (j === 4 ? 0.032 : 0.13)),
        p[2] + cos(k) * d,
      ]);
    }
    rings.push(row);
  }
  const white = 0xceeeff;
  s.loft(rings.slice(0, 4), tint(c, 0.52), Mat.Distant, false, true, snow ? blend(c, white, 0.47) : c);
  s.loft(
    rings.slice(3),
    snow ? blend(c, white, 0.64) : c,
    Mat.Distant,
    false,
    true,
    snow ? white : tint(c, 1.158),
  );
}
export function banner(
  s: Sculpt,
  p: V,
  yaw: number,
  c: number,
  h = 2.2,
  w = 1.006,
  mark = brass,
  crest = true,
) {
  s.group(T(...p, yaw), () => {
    s.rod([-w * 0.61, 0.032, 0], [w * 0.61, 0.032, 0], 0.039, 0x704334, Mat.Wood);
    for (const side of sides) bolt(s, [side * w * 0.632, 0.032, 0], 0.069, mark);
    const cloth = (u: number, v: number): V => {
      const k = u * 2 - 1;
      return [
        w * k * 0.5 + 0.047 * v,
        -h * v * (1 - 0.18 * abs(k)),
        0.046 * sin(TAU * 2.35 * u + v * 0.78) + 0.035 * v,
      ];
    };
    s.patch(16, 6, cloth, (u, v) => tint(c, 1 - 0.16 * cos(14 * u) - v * 0.091), Mat.Banner);
    for (const k of [0.023, 0.941]) {
      s.patch(1, 6, (u, v) => sum(cloth(k + u * 0.026, v), [0, 0, 0.009]), mark, Mat.Banner);
    }
    if (crest) {
      for (const side of sides) {
        const from: V = [0, -h * 0.182, 0.107],
          mid: V = [side * w * 0.229, -h * 0.39, 0.101],
          to: V = [0, -h * 0.654, 0.103];
        s.rod(from, mid, w * 0.021, mark, Mat.Brass, w * 0.042, 4);
        s.rod(mid, to, w * 0.042, mark, Mat.Brass, w * 0.013, 4);
      }
      s.crystal([0, -0.41 * h, 0.095], w * 0.071, h * 0.222, mark, Mat.Brass);
    }
  });
}
export function parapet(s: Sculpt, r: Region, w: number, h: number, d: number, detail = true) {
  s.box([0, h * 0.5, 0], [w, h, d], tint(r.stone, 0.86), Mat.Masonry, 0.12);
  for (const y of [0.23, h - 0.14]) s.box([0, y, 0], [w + 0.042, 0.254, d + 0.177], r.trim, Mat.Stone, 0.049);
  const n = Math.max(2, Math.round(w / 1.49));
  const q = w / n;
  for (let i = 0; i < n; i++) {
    const x = q * (i + 0.5) - w * 0.5;
    s.box([x, h + 0.296, 0], [q * 0.58, 0.731, d * 0.87], r.stone, Mat.Stone, 0.071);
    if (detail) s.box([x, h + 0.573, 0], [q * 0.623, 0.264, d * 0.91], r.trim, Mat.Stone, 0.06);
    if (i % 3 === 0 && detail) {
      s.box([x, h * 0.5, d * 0.45], [0.457, h - 0.143, 0.429], r.stone, Mat.Stone, 0.048);
      s.box([x, 0.631, d * 0.45], [0.644, 1.267, 0.653], r.trim, Mat.Stone, 0.084);
      s.box([x, h - 0.499, d * 0.451], [0.536, 0.392, 0.496], r.trim, Mat.Stone, 0.056);
    }
  }
}
export function turret(s: Sculpt, r: Region, h: number, w: number, detail = true, flag = true) {
  const core: V = [0, 0, 0];
  s.lathe(
    core,
    [
      [-0.58, w * 1.168],
      [0.156 * h, w],
      [0.678 * h, w * 0.875],
      [0.704 * h, w * 1.046],
      [0.908 * h, w * 1.046],
      [0.988 * h, w * 0.93],
    ],
    tint(r.stone, 0.761),
    Mat.Stone,
    12,
    false,
    true,
    tint(r.trim, 1.08),
  );
  for (const y of [0.13, 0.679, 0.716, 0.967, 1]) {
    const q = y > 0.7 ? 1.107 : 1;
    s.cylinder([0, y * h, 0], q * w, w * 0.095, r.trim, Mat.Stone, 12, q * w * 1.016);
  }
  for (let i = 0; i < 8; i++) {
    const yaw = (TAU * i) / 8;
    s.group(T(0, 0, 0, yaw), () => {
      s.box([0, h * 0.833, w * 1.032], [w * 0.267, h * 0.14, w * 0.078], ink, Mat.Stone, 0.046);
      s.box([0, h * 0.831, w * 1.076], [w * 0.158, h * 0.107, w * 0.026], r.light, Mat.Light);
      if (detail) {
        s.box([0, h * 0.83, w * 1.097], [w * 0.041, h * 0.147, w * 0.074], r.trim, Mat.Stone);
        s.box([0, h * 0.85, w * 1.099], [w * 0.29, h * 0.024, w * 0.051], r.trim, Mat.Stone);
        s.box([0, h * 0.46, w * 0.931], [w * 0.143, h * 0.113, w * 0.066], 0x293147, Mat.Stone);
        s.box([0, h * 0.467, w * 0.97], [w * 0.072, h * 0.076, w * 0.02], r.light, Mat.Light);
      }
    });
  }
  // Pagoda-like stepped roofs with a concave silhouette.
  const rh = w * 2.173;
  for (let k = 0; k < 4; k++) {
    const a = [1.392, 0.945, 0.597, 0.331][k],
      b = [0.849, 0.531, 0.278, 0.047][k];
    const y = h + rh * k * 0.214;
    s.lathe(
      [0, y, 0],
      [
        [-0.082 * w, w * a],
        [0, w * a * 1.012],
        [rh * 0.082, w * (a * 0.69 + b * 0.31)],
        [rh * 0.243, w * b],
      ],
      tint(r.roof, 0.622),
      Mat.Tile,
      12,
      false,
      true,
      tint(r.roof, 1.307),
    );
    if (detail)
      s.cylinder([0, y - 0.029 * w, 0], w * a * 1.014, 0.042 * w, k % 2 ? brass : r.trim, Mat.Metal, 12);
  }
  const peak = h + rh * 0.91;
  s.rod([0, peak - 0.082, 0], [0, peak + w * 0.88, 0], 0.044 * w, r.metal, Mat.Brass, 0.031 * w);
  bolt(s, [0, peak, 0.0], w * 0.11, r.metal);
  if (flag) {
    for (let i = 0; i < 2; i++)
      s.tri(
        [0, peak + w * (0.807 - 0.246 * i), 0],
        [0, peak + w * (0.527 - 0.236 * i), 0],
        [w * (i ? 0.86 : 1.205), peak + w * (0.469 - 0.151 * i), 0],
        r.cloth,
        Mat.Banner,
      );
  }
}
export function castle(s: Sculpt, r: Region, seed = 1, crystal = true) {
  const rng = random(seed);
  s.lathe(
    O,
    [
      [-7.3, 0.12],
      [-4.5, 2.52],
      [-2.13, 5.25],
      [-0.4, 6.53],
      [0.107, 6.11],
    ],
    0x30374f,
    Mat.Distant,
    11,
    false,
    true,
    r.stone,
  );
  s.cylinder([0, 0.141, 0], 6.049, 0.628, r.trim, Mat.Stone, 12);
  for (let k = 0; k < 8; k++) {
    const a = (k * TAU) / 8;
    s.group(T(4.683 * sin(a), 0, 4.683 * cos(a), a), () => {
      turret(s, r, 2.51 + rng() * 2.047, 0.745 + rng() * 0.279, false, rng() > 0.4);
    });
    const a2 = a + PI / 8;
    s.group(T(4.379 * sin(a2), 0, 4.379 * cos(a2), a2), () => parapet(s, r, 3.728, 2.292, 0.531, false));
  }
  s.box([0, 3.107, 0], [5.49, 6.201, 4.352], r.stone, Mat.Stone, 0.137);
  for (const x of sides)
    for (const z of sides)
      s.group(T(x * 2.131, 0, z * 1.78), () => turret(s, r, 5.621 + rng() * 2.371, 0.971, false));
  s.group(T(0, 1.725, 0), () => turret(s, r, 7.597, 1.52, false));
  if (crystal) {
    s.crystal([0, 13.933, 0], 0.692, 2.816, arc);
    s.group(T(0, 13.938, 0, 0, 0.511), () => s.hoop(O, 1.251, 0.039, 0x58eeec, Mat.Light, 20, 5));
  }
}
/** A continuous ridgeline fills the horizon at every heading. Facets are
 * shaped by the same ridge samples at each elevation, with wind-carved
 * saddles, darker folds below and exposed snow around the highest peaks. */
export function alpineRange(s: Sculpt, r: Region, map: number, b: number) {
  const rand = random(0x71bc + map);
  const rock = blend(r.roof, 0x44496e, 0.637);
  const frost = map === RegionId.FrostveilPass || map === RegionId.GalehookIsles;
  const ash = map === RegionId.LanternQuarry || map === RegionId.AshenFoundry || map === RegionId.RiftNexus;
  const snow = ash ? blend(r.light, rock, 0.688) : 0xe9f3ff;
  for (let layer = 0; layer < 2; layer++) {
    const count = layer ? 161 : 213;
    const radius = b + 79 - layer * 22;
    const folds = Array.from({ length: count }, () => rand());
    const peaks = Array.from({ length: count }, (_, i) => {
      const k = (i * TAU) / count;
      const a = sin(k * 5 + layer * 2.7),
        v = cos(k * 9 - 1.355 + layer);
      const rock = 0.23 + 0.072 * a + 0.041 * v + 0.056 * sin(19 * k + 0.776 * layer) + 0.017 * cos(k * 29);
      return max(0.056, rock + 0.093 * (folds[i] - 0.5) - layer * 0.106);
    });
    const rows: V[][] = [];
    for (let ring = 0; ring < 5; ring++) {
      const plane: V[] = [];
      for (let j = 0; j < count; j++) {
        const k = (j * TAU) / count;
        const y = [-0.274, 0.291, 0.617, 0.862 + 0.074 * sin(k * 21), 1][ring];
        const depth = radius * (0.779 + 0.213 * y + (0.116 + 0.037 * y) * (folds[j] - 0.5));
        const az = k + 0.03 * cos(k * 6 + layer) * (1 - y);
        const h = radius * (peaks[j] * y + 0.034 * sin(16 * k) * (1 - y));
        plane.push([depth * sin(az), h - 0.71, depth * cos(az)]);
      }
      rows.push(plane);
    }
    for (let j = 0; j < count; j++) {
      const next = (j + 1) % count;
      const f = clamp(0.634 + 1.713 * (folds[j] - folds[next]), 0.36, 1.328);
      const base = tint(rock, (layer ? 0.721 : 1.168) * f);
      const summit = clamp((peaks[j] - (frost ? 0.12 : ash ? 0.316 : 0.246)) * 12);
      for (let a = 0; a < 4; a++) {
        const x = rows[a][j],
          y = rows[a][next],
          z = rows[a + 1][j],
          q = rows[a + 1][next];
        const ice = summit * (a === 3 ? 0.931 : a === 2 ? (frost ? 0.31 : 0.172) : 0);
        const c = blend(tint(base, 0.583 + 0.188 * a), tint(snow, 0.73 + f * 0.23), ice);
        s.tri(x, y, z, c, Mat.Distant);
        s.tri(y, q, z, tint(c, 0.741 + folds[next] * 0.416), Mat.Distant);
      }
    }
  }
}
export function horizon(stage: Stage, r: Region, map: number, b: number, camp = false) {
  const prefix = (camp ? 'camp' : 'mission') + 'vista/' + map + '/' + r.roof;
  stage.draw(
    prefix,
    (s) => {
      const rng = random(991 + map);
      alpineRange(s, r, map, b);
      for (let i = 0; i < 12; i++) {
        const a = (TAU * (i + rng() * 0.32)) / 12;
        const d = b * 2.137 + 14 + rng() * 37;
        const h = d * (0.165 + 0.122 * rng());
        const w = d * (0.087 + 0.102 * rng());
        const p: V = [sin(a) * d, -0.113 * d - 8, cos(a) * d];
        rockSpire(
          s,
          p,
          w,
          h + 6,
          blend(r.roof, 0x374268, 0.42),
          map === RegionId.FrostveilPass || map === RegionId.GalehookIsles || i % 4 === 0,
          i,
        );
      }
      for (let i = 0; i < 22; i++) {
        const a = (TAU * i) / 22;
        const d = b * 1.67 + 7 + rng() * 11;
        rockSpire(
          s,
          [sin(a) * d, -10, cos(a) * d],
          7 + rng() * 8,
          7 + 10 * rng(),
          blend(r.tree, r.roof, 0.56),
          map === RegionId.FrostveilPass,
          77 + i,
        );
      }
    },
    undefined,
    0xffffff,
    1,
    'backdrop',
  );
  if (camp || map === RegionId.EmberfallKeep || map === RegionId.Headquarters) {
    // At Emberfall the elevated north gate hides a small keep directly
    // behind it. Offset the citadel to the east of the portal silhouette.
    const d = camp ? 51 : b + 23;
    const x = camp ? -2 : map === RegionId.EmberfallKeep ? 18.9 : -0.446 * d;
    stage.draw(
      prefix + 'castle',
      (s) => castle(s, r, map),
      T(x, camp ? -1 : 5.193, d, 0.455, 0, 0, camp ? 0.821 : map === RegionId.EmberfallKeep ? 2.094 : 1.17),
      0xffffff,
      1,
      'backdrop',
    );
  }
}
