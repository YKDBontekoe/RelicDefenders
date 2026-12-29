import { RegionId } from '../../../packages/content/ids';
import type { Solid } from '../../../packages/content/layout';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  Mat,
  T,
  O,
  sides,
  PI,
  TAU,
  sin,
  cos,
  max,
  min,
  random,
  tint,
  blend,
} from './sculpt';
import { broadleaf } from './landscape';
import { lantern } from './ambient';
import { wood, iron, brass, bolt } from './weapons';
import { ivy, orePocket, ridge } from './ridges';

/** Hooped posts carry the timber deck across the mouth of a cut.
 * Stay below the cap and leave the adjoining ramps clear. */
function shoring(s: Sculpt, span: number, h: number, lamp: boolean) {
  const height = h - 0.294;
  const post = span * 0.352;
  s.box([0, height, 0.036], [span * 0.951, 0.382, 0.373], wood, Mat.Wood, 0.048);
  s.box([0, height + 0.195, 0.028], [span * 0.97, 0.09, 0.432], iron, Mat.Metal);
  for (const sign of sides) {
    const x = post * sign;
    s.box([x, height / 2, 0.051], [0.423, height, 0.386], tint(wood, 0.774), Mat.Wood, 0.042);
    s.rod([x, height - 1.429, 0.128], [x - sign * 1.39, height, 0.128], 0.198, wood, Mat.Wood, 0.203, 4);
    s.box([x, 0.284, 0.052], [0.559, 0.584, 0.513], iron, Mat.Metal, 0.041);
    for (const y of [0.491, height - 1.414, height]) {
      s.box([x, y, 0.065], [0.488, 0.253, 0.466], iron, Mat.Metal);
      if (s.detail) {
        bolt(s, [x, y, 0.291], 0.091, brass);
        if (y === height) bolt(s, [x - sign * 0.932, height, 0.222], 0.059, brass);
      }
    }
  }
  if (lamp) {
    s.rod([0, height, 0.174], [0, height - 0.427, 0.373], 0.069, iron, Mat.Metal, 0.056, 5);
    lantern(s, [0, height - 0.828, 0.369], 0xffb933, 1.624);
  }
}

/** Keep the top course flat for towers. Each fault below it follows a
 * different profile, sharing vertices between layers and around corners. */
export function outcrop(s: Sculpt, r: Region, q: Solid, map: number) {
  if (q.crest) return ridge(s, r, q, map);
  const { w, d, h } = q;
  const seed = Math.floor(q.x * 373 + q.z * 389);
  const rng = random(seed);
  const glacier = map === RegionId.FrostveilPass,
    meadow = map === RegionId.GalehookIsles || map === RegionId.VerdantRuins;
  const stone = glacier
    ? 0x668eb6
    : map === RegionId.LanternQuarry
      ? 0x725070
      : map === RegionId.RiftNexus
        ? 0x4c3766
        : r.stone;
  const cap = glacier ? 0xdcedfc : meadow ? r.turf : r.trim;
  const rings: V[][] = [[], [], [], [], [], []];
  const base = tint(stone, 0.54);
  for (let i = 0; i < 4; i++) {
    const length = i % 2 ? d : w;
    const depth = (i % 2 ? w : d) * 0.5;
    const angle = (i * PI) / 2;
    const n = max(2, Math.ceil(length / (glacier ? 1.52 : 1.381)));
    for (let j = 0; j < n; j++) {
      const dx = length * ((j + (j ? (rng() - 0.5) * 0.49 : 0)) / n - 0.5);
      const rib = (j % 2 ? -0.08 : 0.108) + 0.083 * (rng() - 0.5);
      const y = h * (0.421 + 0.064 * sin(dx) + 0.215 * rng());
      const gap = 0.029 + 0.078 * rng();
      const ledge = [-0.13, y - gap, y, y + 0.18, h - 0.62 + 0.364 * rng(), h - 0.034];
      const rise = [0.127, -0.101, -0.041, 0.102, -0.017, -0.064];
      for (let k = 0; k < rings.length; k++) {
        const erosion = min(0.449, length * 0.088, depth * 0.21);
        const corner = j === 0 ? erosion * (0.8 + 0.57 * rng()) : 0;
        const lip = k === 5;
        const a = dx + (j ? (0.5 - rng()) * (lip ? 0.05 : 0.458) : corner);
        const b = depth + rise[k] + rib - corner;
        rings[k].push([a * cos(angle) + b * sin(angle), ledge[k], b * cos(angle) - a * sin(angle)]);
      }
    }
    s.group(T(depth * sin(angle), 0, depth * cos(angle), angle), () => {
      if (map === RegionId.LanternQuarry && q.landmark === 'cliff' && h > 4 && length >= 4.7) {
        shoring(s, length, h, i % 2 === 1 || q.z > 0);
      }
      for (let j = 0; j < n; j++) {
        const x = length * ((j + 0.5) / n - 0.5);
        if (glacier || map === RegionId.LanternQuarry) {
          const height = h * (0.49 + 0.469 * rng());
          const width = (length / n) * (0.39 + 0.121 * rng());
          const color = glacier ? (j % 2 ? 0x5391b5 : 0x4c7498) : j % 2 ? 0x885874 : 0x6d4669;
          s.lathe(
            [x, 0, -0.021],
            [
              [0, width, 0.19],
              [height * 0.363, width * 0.88, 0.251],
              [height * 0.682, width * 0.641, 0.16, width * 0.215],
              [height, width * 0.28, 0.076],
            ],
            tint(color, 0.713),
            Mat.Stone,
            6,
            false,
            true,
            tint(color, 1.421),
          );
        }
        if (glacier) {
          const height = 0.411 + 1.12 * rng();
          s.rod(
            [x, h - 0.291, 0.037],
            [x + 0.09, h - 0.291 - height, 0.195],
            0.113 + 0.126 * rng(),
            0xa4ebff,
            Mat.Crystal,
            0.004,
            5,
          );
          if (j % 2)
            s.rod(
              [x - 0.31, h - 0.197, 0.065],
              [x - 0.277, h - 0.61, 0.133],
              0.132,
              0xe6fcff,
              Mat.Stone,
              0.01,
              5,
            );
        } else if (meadow) {
          if (j % 3 === 0) continue;
          const shade = j % 2 ? r.tree : tint(r.turf, 0.85);
          const height = 0.41 + rng() * 0.921;
          for (let k = 0; k < 4; k++) {
            const along = x + 0.238 * (k - 1.5);
            s.tri(
              [along - 0.228, h - 0.12, 0.17],
              [along + 0.228, h - 0.12, 0.17],
              [along - 0.134, h - height * (0.65 + 0.35 * rng()), 0.206],
              shade,
              Mat.Leaf,
            );
          }
        } else if (map === RegionId.LanternQuarry && j % 3 === 1) {
          const size = min(h * 0.427, 0.475 + 0.433 * rng());
          const y = h * (0.183 + 0.446 * rng());
          const hue = (seed + i + j) % 2 ? 0xff9621 : 0x23b7ea;
          s.group(T(x, y, 0.132, 0, 0, 0, size), () => orePocket(s, hue, seed + i * 23 + j));
        } else if (map === RegionId.RiftNexus && j % 3 === 0) {
          const c = r.light;
          for (const k of sides)
            s.group(T(x + k * 0.089, h * 0.45, 0.09, 0, 0, k * 0.46), () =>
              s.crystal(O, 0.113 + 0.067 * rng(), 0.78 + 0.61 * rng(), c, Mat.Crystal, 5),
            );
        }
      }
    });
  }
  s.loft(rings.slice(0, 2), base, Mat.Stone, false, false, tint(stone, 0.83));
  s.loft(
    rings.slice(1, 3),
    glacier ? 0xa9d8ee : map === RegionId.RiftNexus ? r.light : tint(r.trim, 0.66),
    map === RegionId.RiftNexus ? Mat.Crystal : Mat.Stone,
    false,
    false,
  );
  s.loft(rings.slice(2, 5), tint(stone, 0.823), Mat.Stone, false, false, stone);
  s.loft(rings.slice(4), glacier ? 0x97c0d8 : tint(cap, 0.526), Mat.Stone, false, false, cap);
  // A fan follows the same broken rim as the wall below it. A flat box
  // here would leave four sharp corners hanging beyond the cut stone.
  const rim = rings[5];
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i],
      b = rim[(i + 1) % rim.length];
    s.tri(a, b, [0, h, 0], cap, glacier ? Mat.Snow : meadow ? Mat.Floor : Mat.Ground);
  }
}

// A small framed crystal hangs in front of a carved recess. The two sides
// seen from ground level are repeated to face the return route.
function treeCharm(s: Sculpt, r: Region) {
  for (const d of sides) {
    const a: V = [0, 0.894, 0.013],
      b: V = [0.492 * d, 0.097, 0.088],
      c: V = [0, -0.846, 0.03];
    s.tri(a, b, c, 0x263531, Mat.Wood);
    s.line([a, b, c], 0.059, 0xd39844, Mat.Brass, 5);
    s.line(
      [
        [d * 0.116, -0.654, 0.059],
        [d * 0.563, -0.251, 0.11],
        [d * 0.842, 0.171, 0.033],
      ],
      0.044,
      0xb47c34,
      Mat.Brass,
      5,
    );
    s.tri(
      [d * 0.272, -0.612, 0.083],
      [d * 0.871, -0.04, 0.126],
      [d * 0.483, -0.27, 0.12],
      0xa8d94e,
      Mat.Leaf,
    );
  }
  s.crystal([0, 0.021, 0.149], 0.208, 0.88, r.light, Mat.Crystal);
  s.crystal([0, -0.93, 0.041], 0.074, 0.34, 0xffcf59, Mat.Brass);
}

function woodland(s: Sculpt, r: Region, q: Solid, seed: number) {
  const { h, w, d } = q;
  for (let j = 0; j < 4; j++) {
    const a = (j * PI) / 2,
      half = (j % 2 ? d : w) * 0.5,
      depth = (j % 2 ? w : d) * 0.5;
    s.group(T(depth * sin(a), 0, depth * cos(a), a), () => {
      const rng = random(seed + j * 173);
      if (j % 2 === 0 || w >= 3.5)
        s.group(T(0, h * 0.593, 0.018, 0, 0, 0, min(1.195, half * 0.721)), () => treeCharm(s, r));
      for (const dir of sides) {
        ivy(
          s,
          r,
          [dir * half * 0.713, h - 0.143, 0.031],
          0.496 + h * (0.131 + 0.198 * rng()),
          seed + j + dir * 7,
        );
        if (half > 1.3)
          ivy(s, r, [dir * half * 0.511, h - 0.153, 0.038], 0.537 + 0.657 * rng(), seed + dir * 41 + j);
      }
      // Shelves of russet bracket fungi and their cream undersides.
      if (!s.detail) return;
      const side = rng() > 0.5 ? 1 : -1;
      for (let i = 0; i < 3; i++) {
        const size = 0.133 + 0.121 * rng();
        const x = half * side * (0.205 + 0.261 * rng());
        const y = 0.38 + 0.247 * i + 0.155 * rng();
        s.lathe(
          [x, y, -0.089],
          [
            [-0.096, size * 0.52, size * 0.9],
            [0, size * 1.116, size * 1.341],
            [0.051, size, size * 1.121],
            [0.134, 0.063, 0.071],
          ],
          0xffd294,
          Mat.Wood,
          7,
          false,
          true,
          0xb34426,
        );
      }
    });
  }
}

/** The branches fork outside the playable top, keeping a pocket of sky
 * above the crown where a hero can stand and look out across the grove. */
export function elder(s: Sculpt, r: Region, q: Solid, overhead: boolean) {
  const { w, d, h } = q;
  const u = w * 0.5,
    v = d * 0.5;
  const seed = Math.floor(q.x * 93 + q.z * 413);
  const rng = random(seed);
  const bark = 0x784736;
  s.lathe(
    O,
    [
      [0, u, v],
      [0.52, u * 1.08, v * 1.04],
      [h * 0.45, u * 0.85, v * 0.855],
      [h * 0.87, u * 0.941, v * 0.916],
      [h - 0.085, u, v],
    ],
    bark,
    Mat.Wood,
    14,
    false,
    true,
    0x8c5a35,
  );
  s.box([0, h - 0.17, 0], [w, 0.34, d], r.turf, Mat.Floor, 0.126);
  for (let j = 0; j < 12; j++) {
    const a = (TAU * (j + 0.16)) / 12;
    const x = sin(a) * u,
      z = cos(a) * v;
    const k = j * 0.68;
    const joint: V = [x * 0.79, h * 0.45, z * 0.77];
    const c = tint(bark, 0.85 + 0.3 * rng());
    s.rod([x, -0.06, z], joint, 0.372, c, Mat.Wood, 0.242, 7);
    s.rod(joint, [x * 0.89, h - 0.363, z * 0.93], 0.252, c, Mat.Wood, 0.351, 7);
    if (overhead || j % 2) continue;
    const bough: V = [x * 1.43, h + 0.85 + rng(), z * 1.47];
    const tip: V = [x * 1.864, h + 2.55 + rng() * 1.8, z * 1.817];
    s.rod([x * 0.83, h - 1.21, z * 0.86], bough, 0.427, c, Mat.Wood, 0.269);
    s.rod(bough, tip, 0.298, c, Mat.Wood, 0.113);
    const color = blend(r.tree, j % 3 === 0 ? 0xc7d557 : r.leaves, rng() * 0.475);
    broadleaf(s, tip, w * (0.348 + 0.194 * rng()), color, seed + j, !s.detail);
    broadleaf(
      s,
      [bough[0] + sin(k), bough[1] - 0.12, bough[2] + cos(k)],
      w * 0.318,
      tint(color, 1.08),
      seed + j + 49,
      true,
    );
    const light: V = [bough[0], h - 1.4 - rng() * 1.6, bough[2]];
    s.rod(bough, light, 0.03, r.tree, Mat.Wood);
    lantern(s, light, 0xffd76d, 1.47);
  }
  if (!overhead) woodland(s, r, q, seed);
}
