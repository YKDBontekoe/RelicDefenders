import { RegionId } from '../../../../packages/content/ids';
import type { Solid } from '../../../../packages/content/layout';
import type { Region } from './regions';
import {
  type V,
  type Sculpt,
  Mat,
  min,
  max,
  sin,
  cos,
  TAU,
  random,
  lerp,
  tint,
  blend,
  T,
  O,
  sides,
} from '../core/sculpt';
import { tuft } from './landscape';

type Rib = { foot: V; cap: V; n: V };

function rim(q: Solid, d: number): Rib[] {
  const c = q.crest!;
  const u = q.w / 2,
    v = q.d / 2;
  const bottom: V[] = [
    [-u, 0, v],
    [u, 0, v],
    [u, 0, -v],
    [-u, 0, -v],
  ];
  const roof: V[] = [
    [-u + c.west, q.h, v - c.north],
    [u - c.east, q.h, v - c.north],
    [u - c.east, q.h, -v + c.south],
    [-u + c.west, q.h, -v + c.south],
  ];
  const ribs: Rib[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (TAU * i) / 4,
      j = (i + 1) % 4;
    const divisions = max(3, Math.ceil((i % 2 ? q.d : q.w) / (d ? 1.09 : 1.55)));
    for (let k = 0; k < divisions; k++) {
      const n: V = k ? [sin(a), 0, cos(a)] : [sin(a - TAU / 8), 0, cos(a - TAU / 8)];
      ribs.push({
        foot: lerp(bottom[i], bottom[j], k / divisions),
        cap: lerp(roof[i], roof[j], k / divisions),
        n,
      });
    }
  }
  return ribs;
}

/** Each strand follows the face below a walkable ledge. Older leaves
 * are darker near the stem, with new growth toward the tip. */
export function ivy(s: Sculpt, r: Region, origin: V, length: number, seed: number) {
  const rng = random(seed);
  const links = Math.ceil(length / 0.194);
  const stem = (t: number): V => [
    origin[0] + sin(5.1 * t) * 0.111,
    origin[1] - length * t,
    origin[2] - 0.166 * t,
  ];
  if (s.detail) s.line([stem(0), stem(0.28), stem(0.57), stem(0.82), stem(1)], 0.014, r.tree, Mat.Wood, 4);
  for (let i = 0; i < links; i++) {
    const t = i / links;
    const a = stem(t),
      d = i % 2 ? 1 : -1;
    const size = 0.32 * (1.17 - 0.46 * t) * (0.81 + 0.367 * rng());
    const b: V = [a[0] + d * size * 0.354, a[1] + 0.06, a[2] + 0.16];
    const c: V = [a[0] + d * size * 0.742, a[1] - size * 0.778, a[2] + 0.282];
    const e: V = [a[0] - d * size * 0.076, a[1] - size * 0.51, a[2] + 0.146];
    const color = blend(r.tree, 0xc0df55, 0.181 + 0.326 * t + 0.225 * rng());
    s.tri(a, b, c, color, Mat.Leaf);
    s.tri(a, e, c, tint(color, 0.647), Mat.Leaf);
  }
}

/** A split mineral vein with a common, buried root. Each point fans out
 * from the same shelf, so the cluster still reads as ore from far away. */
export function orePocket(s: Sculpt, color: number, seed: number) {
  const rng = random(seed);
  const c = blend(color, 0x443146, 0.717);
  s.oval([0, -0.164, -0.077], [0.656, 0.361, 0.254], 0x342339, Mat.Stone, 7, 4, false, c);
  const count = s.detail ? 3 + Math.floor(3 * rng()) : 3;
  const lean = 1.074 * (rng() - 0.5);
  for (let i = 0; i < count; i++) {
    const k = i / (count - 1) - 0.5;
    const h = (1.147 - 0.978 * Math.abs(k)) * (0.798 + 0.312 * rng());
    const r = 0.144 + 0.051 * rng();
    s.group(T(k * 0.414, -0.334, 0.034 + 0.091 * rng(), 0, 0.062, lean - k * 1.916), () => {
      s.lathe(
        O,
        [
          [0, 0.187],
          [h * 0.664, r],
          [h * 0.769, r * 0.853],
          [h, 0, 0, -0.053],
        ],
        c,
        Mat.Crystal,
        5,
        false,
        false,
        blend(color, 0xffe6bc, 0.047 + rng() * 0.216),
      );
    });
  }
  if (s.detail) {
    for (const dir of sides) {
      const p: V = [dir * 0.519, -0.257, 0.067];
      s.rod(p, [dir * 0.773, -0.424, -0.041], 0.062, color, Mat.Crystal, 0.012, 4);
      s.crystal(p, 0.091, 0.298, color, Mat.Crystal, 5);
    }
  }
}

/** Crag vertices travel from the rectangular bed to an off-centre
 * summit. The same four insets drive the camera, hero feet and Rapier.
 * Facets below the snow line break into ribs, with no lid across the sky. */
export function ridge(s: Sculpt, r: Region, q: Solid, map: number) {
  const c = q.crest!;
  const h = q.h - c.rise;
  const ice = map === RegionId.FrostveilPass,
    green = map === RegionId.VerdantRuins || map === RegionId.GalehookIsles,
    rift = map === RegionId.RiftNexus;
  const rock = ice ? 0x526980 : green ? 0x5d6960 : rift ? 0x50335a : 0x684459;
  const seam = ice ? 0x74b7d2 : green ? 0x879277 : rift ? 0xf981fc : 0xb87867;
  const crown = ice ? 0xe8f7ff : green ? r.turf : rift ? 0x9367be : 0xb06e65;
  const flank = ice ? 0x6a8aab : green ? 0x879562 : rift ? 0x594695 : 0x895576;
  const rng = random(Math.round(923 * q.z + 1863 * q.x + q.w * 19));
  const ribs = rim(q, s.detail);
  const rows: V[][] = Array.from({ length: 9 }, () => []);
  for (const [j, { foot, cap, n }] of ribs.entries()) {
    const buff = (p: V, y: number, offset: number): V => [p[0] + n[0] * offset, y, p[2] + n[2] * offset];
    const frost = ice ? 0.12 + 0.51 * rng() : 0.4 + 0.38 * rng();
    const cut = h * (0.24 + 0.202 * rng());
    const ridge = (j % 3 === 0 ? 0.174 : -0.126) + 0.146 * rng();
    const point = (k: number, d: number) => buff(lerp(foot, cap, k), h + c.rise * k, d);
    rows[0].push(buff(foot, -0.063, 0.072));
    rows[1].push(buff(foot, cut, ridge - 0.085));
    rows[2].push(buff(foot, cut + 0.065, ridge + 0.01));
    rows[3].push(buff(foot, h * (0.57 + 0.29 * rng()), ridge));
    rows[4].push(buff(foot, h, ridge));
    rows[5].push(point(frost * 0.59, ridge * 1.38));
    rows[6].push(point(frost, -0.064 + 0.158 * rng()));
    rows[7].push(point(frost + 0.039, ridge * 0.85));
    rows[8].push(cap);
    if (!s.detail && j % 2) continue;
    // Herringbone pressure fractures, leaning with the face of the mountain.
    const tip = point(0.37 + 0.56 * rng(), 0.107);
    const base = buff(foot, 0.03, 0.009);
    const joint = buff(foot, h * 0.73, 0.109);
    const width = 0.136 + rng() * 0.193;
    const shade = tint(rock, 0.947 + 0.371 * rng());
    s.rod(base, joint, width, shade, Mat.Stone, width * 0.764, 5);
    s.rod(joint, tip, width * 0.764, blend(shade, flank, 0.51), Mat.Stone, 0.019, 5);
    if (ice) {
      // Wind-packed snow gathers on the leeward side and fills the
      // hollows between blue buttresses. Small shards grow in clusters.
      const loading = 0.28 + 0.75 * rng();
      s.group(T(...buff(foot, 0, 0.075), Math.atan2(n[0], n[2])), () => {
        const spread = 0.47 + 0.54 * rng();
        s.lathe(
          O,
          [
            [-0.124, spread, loading * 0.68],
            [0.085, spread * 0.844, loading * 0.52],
            [0.292 * loading, spread * 0.523, loading * 0.33, 0.046, -0.076],
            [0.48 * loading, spread * 0.206, 0.094, 0.124, -0.159],
          ],
          0xa0c0d8,
          Mat.Snow,
          7,
          true,
          true,
          0xe7f9ff,
        );
        if (rng() > 0.31) return;
        for (let i = 0; i < 3; i++) {
          const h = loading * (0.64 + rng() * 1.14);
          s.lathe(
            [(i - 1) * 0.178, 0, 0.076],
            [
              [0, 0.12],
              [h * 0.69, 0.113, 0.107, 0.088 * (i - 1), 0.097],
              [h, 0.009, 0.009, 0.186 * (i - 1), 0.144],
            ],
            0x326b89,
            i === 1 ? Mat.Crystal : Mat.Stone,
            5,
            false,
            true,
            0xacefff,
          );
        }
      });
      // Striations climb obliquely to the summit. Interrupted snowfields
      // expose alternating pale and dark bands across adjacent facets.
      if (rng() > 0.44) {
        const k = 0.345 + rng() * 0.32;
        const a = point(k * 0.42, 0.004);
        const b = point(k, 0.19);
        const v = point(k + 0.248, 0.136);
        const cone = 0.173 + 0.194 * rng();
        s.rod(a, b, cone * 0.785, 0x74a7c7, Mat.Stone, cone, 6);
        s.rod(b, v, cone, 0xb7d9e8, Mat.Snow, 0.016, 6);
      }
      const root = buff(foot, h * 0.967, 0.134);
      if (rng() < 0.306)
        for (const d of sides) {
          const scale = (d > 0 ? 0.422 : 0.68) + 0.29 * rng();
          const x = root[0] + n[2] * d * 0.117,
            z = root[2] - n[0] * d * 0.117;
          s.rod(
            [x, root[1], z],
            [x + n[0] * 0.111, root[1] - min(1.33, h * 0.69) * scale, z + n[2] * 0.111],
            d > 0 ? 0.124 : 0.072,
            0x93d9ed,
            Mat.Crystal,
            0.003,
            5,
          );
        }
    } else if (green) {
      const p = point(frost + 0.063, 0.114);
      tuft(s, p, tint(r.tree, 1.16), 0.238 + rng() * 0.155, j + map);
      if (j % 3 === 2) {
        const a = buff(foot, h - 0.098, 0.172);
        s.group(T(...a, Math.atan2(n[0], n[2])), () =>
          ivy(s, r, O, min(h * 0.77, 1.43 + sin(q.x + j * 2.71) * 0.657), 181 * j + q.z),
        );
      }
    } else if (j % 3 === 2) {
      const a = buff(foot, h * 0.41, 0.129);
      if (rift) {
        for (const d of sides)
          s.group(T(...a, Math.atan2(n[0], n[2]), 0.181, d * 0.513), () =>
            s.crystal(O, 0.125 + rng() * 0.073, 0.66 + rng() * 0.88, 0xe179ff, Mat.Crystal, 5),
          );
      } else {
        const seed = Math.floor(31 * q.x + 113 * q.z) + 71 * j;
        if (seed % 3 === 0) continue;
        const size = min(h * 0.413, 0.79 + 0.327 * sin(seed));
        const root = buff(foot, h * (0.418 + 0.245 * sin(seed * 1.569)), 0.135);
        s.group(T(...root, Math.atan2(n[0], n[2]), 0, 0, size), () =>
          orePocket(s, j % 2 ? 0xf28025 : 0x31bfdc, seed),
        );
      }
    }
  }
  for (const [i, row] of rows.entries()) {
    const j0 = i - 1;
    if (j0 < 0) continue;
    const color = [
      tint(rock, 0.63),
      seam,
      rock,
      tint(flank, 0.746),
      flank,
      blend(flank, crown, 0.27),
      ice ? 0xa9d2ec : seam,
      crown,
    ][j0];
    const mat = ice && j0 === 7 ? Mat.Snow : rift && j0 === 1 ? Mat.Crystal : Mat.Stone;
    for (let j = 0; j < row.length; j++) {
      const k = (j + 1) % row.length;
      const a = rows[j0][j],
        b = rows[j0][k];
      s.tri(a, b, row[k], tint(color, 0.818 + rng() * 0.264), mat);
      s.tri(a, row[k], row[j], tint(color, 0.934 + rng() * 0.247), mat);
    }
  }
  const cap = rows[8];
  const summit: V = [(c.west - c.east) * 0.5, q.h, (c.south - c.north) * 0.5];
  for (let j = 0; j < cap.length; j++)
    s.tri(cap[j], cap[(j + 1) % cap.length], summit, crown, ice ? Mat.Snow : green ? Mat.Floor : Mat.Stone);
}
